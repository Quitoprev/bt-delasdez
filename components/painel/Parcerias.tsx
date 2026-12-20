"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Parceiro = {
  id: number;
  nome: string;
  categoria: string;
  resumo: string;
  descricao: string | null;
  cupom: string | null;
  como_usar: string | null;
  instagram: string | null;
  whatsapp: string | null;
  site: string | null;
  endereco: string | null;
  logo_path: string | null;
  cor: string | null;
  destaque: boolean;
  valido_ate: string | null;
  ordem: number;
  ativo: boolean;
};

type Uso = { id: number; usos_total: number; usos_no_mes: number; atletas_diferentes: number };

const CATEGORIAS = ["Equipamentos", "Moda", "Saúde", "Alimentação", "Estética", "Academia", "Outros"];

const VAZIO = {
  nome: "", categoria: "Equipamentos", resumo: "", descricao: "", cupom: "", como_usar: "",
  instagram: "", whatsapp: "", site: "", endereco: "", valido_ate: "", destaque: false, ativo: true, ordem: 0,
};
type Form = typeof VAZIO;

function logoUrl(path: string) {
  return supabase.storage.from("parceiros").getPublicUrl(path).data.publicUrl;
}

export default function Parcerias({ aviso }: { aviso: (m: string) => void }) {
  const [lista, setLista] = useState<Parceiro[] | null>(null);
  const [usos, setUsos] = useState<Record<number, Uso>>({});
  const [erroTabela, setErroTabela] = useState(false);
  const [editando, setEditando] = useState<Parceiro | "novo" | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("parceiros").select("*").order("destaque", { ascending: false }).order("ordem").order("nome");
    if (error) { setErroTabela(true); setLista([]); return; }
    setLista((data as Parceiro[]) ?? []);
    const { data: rel } = await supabase.from("relatorio_parcerias").select("id, usos_total, usos_no_mes, atletas_diferentes");
    setUsos(Object.fromEntries(((rel as Uso[]) ?? []).map((u) => [u.id, u])));
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  async function alternarAtivo(p: Parceiro) {
    const { error } = await supabase.from("parceiros").update({ ativo: !p.ativo }).eq("id", p.id);
    if (error) return aviso("Não deu para alterar: " + error.message);
    aviso(p.ativo ? "Parceiro escondido do Clube" : "Parceiro visível no Clube");
    carregar();
  }

  if (editando)
    return (
      <Formulario
        parceiro={editando === "novo" ? null : editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={async (m) => { aviso(m); setEditando(null); await carregar(); }}
        aviso={aviso}
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-azul">Parcerias do Clube</h2>
          <p className="text-sm text-azul/60">O que você cadastrar aqui aparece na hora em /clube/parcerias.</p>
        </div>
        <button onClick={() => setEditando("novo")} className="rounded-full bg-laranja px-5 py-2.5 font-bold text-white shadow hover:bg-laranja-600">
          + Novo parceiro
        </button>
      </div>

      {erroTabela && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Não consegui ler a tabela de parceiros. Confira se o <b>clube_parcerias.sql</b> foi rodado e se o seu login está na tabela <b>admins</b>.
        </div>
      )}

      {!lista ? (
        <div className="rounded-3xl bg-white p-10 text-center text-azul/60">Carregando…</div>
      ) : lista.length === 0 && !erroTabela ? (
        <div className="rounded-3xl bg-white p-10 text-center text-azul/60">
          Nenhum parceiro ainda. Clique em <b>+ Novo parceiro</b> para começar.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {lista.map((p) => {
            const u = usos[p.id];
            const vencido = p.valido_ate && p.valido_ate < new Date().toISOString().slice(0, 10);
            return (
              <div key={p.id} className={`rounded-3xl bg-white p-4 shadow-sm ${p.ativo && !vencido ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  {p.logo_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl(p.logo_path)} alt="" className="h-14 w-14 rounded-2xl object-cover" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-black text-white" style={{ background: p.cor || "#2A2A9E" }}>
                      {p.nome.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-azul">{p.nome}</span>
                      {p.destaque && <span className="rounded-full bg-amarelo/30 px-2 py-0.5 text-[10px] font-bold uppercase text-azul">Destaque</span>}
                      {!p.ativo && <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-bold uppercase text-gray-600">Escondido</span>}
                      {vencido && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">Vencido</span>}
                    </div>
                    <div className="text-sm font-bold text-laranja">{p.resumo}</div>
                    <div className="text-xs text-azul/60">
                      {p.categoria}{p.cupom ? ` · cupom ${p.cupom}` : ""}{p.valido_ate ? ` · até ${p.valido_ate.split("-").reverse().join("/")}` : ""}
                    </div>
                    <div className="mt-1 text-xs text-azul/60">
                      {u ? `${u.usos_no_mes} usos no mês · ${u.usos_total} no total · ${u.atletas_diferentes} atletas` : "Nenhum uso ainda"}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button onClick={() => setEditando(p)} className="rounded-full border-2 border-azul/15 px-4 py-1.5 text-sm font-bold text-azul hover:border-laranja/40">Editar</button>
                  <button onClick={() => alternarAtivo(p)} className="rounded-full border-2 border-azul/15 px-4 py-1.5 text-sm font-bold text-azul/70 hover:border-laranja/40">
                    {p.ativo ? "Esconder" : "Mostrar"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Formulario({
  parceiro, aoFechar, aoSalvar, aviso,
}: { parceiro: Parceiro | null; aoFechar: () => void; aoSalvar: (m: string) => Promise<void>; aviso: (m: string) => void }) {
  const [f, setF] = useState<Form>(() =>
    parceiro
      ? {
          nome: parceiro.nome, categoria: parceiro.categoria, resumo: parceiro.resumo,
          descricao: parceiro.descricao ?? "", cupom: parceiro.cupom ?? "", como_usar: parceiro.como_usar ?? "",
          instagram: parceiro.instagram ?? "", whatsapp: parceiro.whatsapp ?? "", site: parceiro.site ?? "",
          endereco: parceiro.endereco ?? "", valido_ate: parceiro.valido_ate ?? "", destaque: parceiro.destaque,
          ativo: parceiro.ativo, ordem: parceiro.ordem ?? 0,
        }
      : VAZIO
  );
  const [logo, setLogo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const categorias = CATEGORIAS.includes(f.categoria) ? CATEGORIAS : [...CATEGORIAS, f.categoria];

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!f.nome.trim() || !f.resumo.trim()) return aviso("Preencha o nome e o resumo da oferta.");
    setSalvando(true);
    try {
      let logo_path = parceiro?.logo_path ?? null;
      if (logo) {
        const ext = (logo.name.split(".").pop() || "png").toLowerCase();
        const nomeArq = `${Date.now()}-${f.nome.trim().toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.${ext}`;
        const { error: errUp } = await supabase.storage.from("parceiros").upload(nomeArq, logo, { contentType: logo.type });
        if (errUp) throw new Error("logo: " + errUp.message);
        logo_path = nomeArq;
      }
      const linha = {
        nome: f.nome.trim(),
        categoria: f.categoria,
        resumo: f.resumo.trim(),
        descricao: f.descricao.trim() || null,
        cupom: f.cupom.trim().toUpperCase() || null,
        como_usar: f.como_usar.trim() || null,
        instagram: f.instagram.replace("@", "").trim() || null,
        whatsapp: f.whatsapp.replace(/\D/g, "") || null,
        site: f.site.trim() || null,
        endereco: f.endereco.trim() || null,
        valido_ate: f.valido_ate || null,
        destaque: f.destaque,
        ativo: f.ativo,
        ordem: Number(f.ordem) || 0,
        logo_path,
      };
      const { error } = parceiro
        ? await supabase.from("parceiros").update(linha).eq("id", parceiro.id)
        : await supabase.from("parceiros").insert(linha);
      if (error) throw new Error(error.message);
      await aoSalvar(parceiro ? "Parceiro atualizado" : "Parceiro cadastrado");
    } catch (err) {
      aviso("Não deu para salvar: " + (err as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const campo = "w-full rounded-xl border-2 border-azul/15 bg-white px-3 py-2 text-azul outline-none focus:border-laranja";
  const rotulo = "mb-1 block text-xs font-bold uppercase tracking-wider text-azul/70";

  return (
    <form onSubmit={salvar} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-extrabold text-azul">{parceiro ? "Editar parceiro" : "Novo parceiro"}</h2>
        <button type="button" onClick={aoFechar} className="text-sm font-bold text-azul/60 hover:text-azul">Voltar</button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <label><span className={rotulo}>Nome da empresa *</span><input className={campo} value={f.nome} onChange={set("nome")} placeholder="Arena Shop" /></label>
        <label><span className={rotulo}>Categoria</span>
          <select className={campo} value={f.categoria} onChange={set("categoria")}>
            {categorias.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="md:col-span-2"><span className={rotulo}>Oferta em uma linha *</span><input className={campo} value={f.resumo} onChange={set("resumo")} placeholder="15% off em raquetes e bolinhas" /></label>
        <label className="md:col-span-2"><span className={rotulo}>Detalhes e regras</span><textarea className={campo} rows={3} value={f.descricao} onChange={set("descricao")} placeholder="Válido na loja física e no site. Não cumulativo." /></label>
        <label><span className={rotulo}>Cupom</span><input className={campo} value={f.cupom} onChange={set("cupom")} placeholder="BTDELAS15" /></label>
        <label><span className={rotulo}>Válido até</span><input type="date" className={campo} value={f.valido_ate} onChange={set("valido_ate")} /></label>
        <label className="md:col-span-2"><span className={rotulo}>Como usar</span><input className={campo} value={f.como_usar} onChange={set("como_usar")} placeholder="Mostre o cartão do Clube no caixa ou use o cupom no site." /></label>
        <label><span className={rotulo}>Instagram</span><input className={campo} value={f.instagram} onChange={set("instagram")} placeholder="perfildaloja" /></label>
        <label><span className={rotulo}>WhatsApp</span><input className={campo} value={f.whatsapp} onChange={set("whatsapp")} placeholder="82 99999-9999" /></label>
        <label><span className={rotulo}>Site</span><input className={campo} value={f.site} onChange={set("site")} placeholder="https://..." /></label>
        <label><span className={rotulo}>Endereço</span><input className={campo} value={f.endereco} onChange={set("endereco")} placeholder="Rua X, 123 – Ponta Verde" /></label>
        <label><span className={rotulo}>Logo (imagem)</span>
          <input type="file" accept="image/*" className={campo} onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
          {parceiro?.logo_path && !logo && <span className="mt-1 block text-xs text-azul/60">Já tem logo. Escolha outro arquivo só se quiser trocar.</span>}
        </label>
        <label><span className={rotulo}>Ordem (menor aparece primeiro)</span><input type="number" className={campo} value={f.ordem} onChange={set("ordem")} /></label>
      </div>

      <div className="flex flex-wrap gap-6 text-sm font-bold text-azul">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.destaque} onChange={(e) => setF({ ...f, destaque: e.target.checked })} /> Destaque no topo</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Visível no Clube</label>
      </div>

      <div className="flex gap-3">
        <button type="submit" disabled={salvando} className="rounded-full bg-azul px-6 py-3 font-bold text-white disabled:opacity-50">
          {salvando ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" onClick={aoFechar} className="rounded-full border-2 border-azul/15 px-6 py-3 font-bold text-azul">Cancelar</button>
      </div>
    </form>
  );
}
