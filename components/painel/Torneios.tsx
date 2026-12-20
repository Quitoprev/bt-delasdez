"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Torneio = {
  id: string;
  nome: string;
  tipo: "super8" | "outro";
  data_hora: string;
  local: string | null;
  descricao: string | null;
  valor: number | null;
  vagas_c: number;
  vagas_d: number;
  abertura_clube: string | null;
  abertura_geral: string | null;
  encerramento: string | null;
  link_externo: string | null;
  ativo: boolean;
};

type Insc = { torneio_id: string | null; categoria: "C" | "D"; status: string };

const FUSO = "America/Maceio";

// datetime-local <-> ISO, sempre no horário de Maceió (UTC-3, sem horário de verão)
function paraCampo(iso: string | null) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}
function deCampo(v: string) {
  return v ? new Date(v + ":00-03:00").toISOString() : null;
}
function quando(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });
}

const VAZIO = {
  nome: "", tipo: "super8" as "super8" | "outro", data_hora: "", local: "", descricao: "", valor: "30",
  vagas_c: "24", vagas_d: "16", abertura_clube: "", abertura_geral: "", encerramento: "", link_externo: "", ativo: true,
};
type Form = typeof VAZIO;

export default function Torneios({ aviso }: { aviso: (m: string) => void }) {
  const [lista, setLista] = useState<Torneio[] | null>(null);
  const [insc, setInsc] = useState<Insc[]>([]);
  const [erro, setErro] = useState(false);
  const [editando, setEditando] = useState<Torneio | "novo" | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("torneios").select("*").order("data_hora", { ascending: false });
    if (error) { setErro(true); setLista([]); return; }
    setLista((data as Torneio[]) ?? []);
    const { data: i } = await supabase.from("inscricoes").select("torneio_id, categoria, status").not("torneio_id", "is", null);
    setInsc((i as Insc[]) ?? []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const conta = (t: string, c: "C" | "D", espera = false) =>
    insc.filter((i) => i.torneio_id === t && i.categoria === c && (espera ? i.status === "espera" : i.status !== "espera")).length;

  if (editando)
    return (
      <Formulario
        torneio={editando === "novo" ? null : editando}
        aoFechar={() => setEditando(null)}
        aoSalvar={async (m) => { aviso(m); setEditando(null); await carregar(); }}
        aviso={aviso}
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-azul">Torneios do Clube</h2>
          <p className="text-sm text-azul/60">Aparecem em /clube/torneios. As atletas do Clube se inscrevem 24h antes da abertura geral.</p>
        </div>
        <button onClick={() => setEditando("novo")} className="rounded-full bg-laranja px-5 py-2.5 font-bold text-white shadow hover:bg-laranja-600">
          + Novo torneio
        </button>
      </div>

      {erro && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Não consegui ler a tabela de torneios. Confira se o <b>clube_torneios.sql</b> foi rodado no Supabase.
        </div>
      )}

      {!lista ? (
        <div className="rounded-3xl bg-white p-10 text-center text-azul/60">Carregando…</div>
      ) : lista.length === 0 && !erro ? (
        <div className="rounded-3xl bg-white p-10 text-center text-azul/60">Nenhum torneio ainda. Clique em <b>+ Novo torneio</b>.</div>
      ) : (
        <div className="space-y-3">
          {lista.map((t) => {
            const geral = t.abertura_geral ?? (t.abertura_clube ? new Date(new Date(t.abertura_clube).getTime() + 86400000).toISOString() : null);
            return (
              <div key={t.id} className={`rounded-3xl bg-white p-4 shadow-sm ${t.ativo ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-azul">{t.nome} {!t.ativo && <span className="ml-1 rounded-full bg-gray-200 px-2 py-0.5 text-[10px] uppercase text-gray-600">Escondido</span>}</div>
                    <div className="text-sm text-azul/70">{quando(t.data_hora)}{t.local ? ` · ${t.local}` : ""}</div>
                    <div className="mt-1 text-xs text-azul/60">
                      Clube abre {quando(t.abertura_clube)} · geral {quando(geral)}
                    </div>
                  </div>
                  <button onClick={() => setEditando(t)} className="rounded-full border-2 border-azul/15 px-4 py-1.5 text-sm font-bold text-azul hover:border-laranja/40">Editar</button>
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-azul">
                  {t.vagas_c > 0 && <span>Cat. C: <b>{conta(t.id, "C")}</b>/{t.vagas_c} · espera {conta(t.id, "C", true)}</span>}
                  {t.vagas_d > 0 && <span>Cat. D: <b>{conta(t.id, "D")}</b>/{t.vagas_d} · espera {conta(t.id, "D", true)}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Formulario({ torneio, aoFechar, aoSalvar, aviso }: { torneio: Torneio | null; aoFechar: () => void; aoSalvar: (m: string) => Promise<void>; aviso: (m: string) => void }) {
  const [f, setF] = useState<Form>(() =>
    torneio
      ? {
          nome: torneio.nome, tipo: torneio.tipo, data_hora: paraCampo(torneio.data_hora), local: torneio.local ?? "",
          descricao: torneio.descricao ?? "", valor: torneio.valor != null ? String(torneio.valor) : "",
          vagas_c: String(torneio.vagas_c), vagas_d: String(torneio.vagas_d),
          abertura_clube: paraCampo(torneio.abertura_clube), abertura_geral: paraCampo(torneio.abertura_geral),
          encerramento: paraCampo(torneio.encerramento), link_externo: torneio.link_externo ?? "", ativo: torneio.ativo,
        }
      : VAZIO
  );
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!f.nome.trim() || !f.data_hora) return aviso("Preencha o nome e a data do torneio.");
    setSalvando(true);
    const linha = {
      nome: f.nome.trim(), tipo: f.tipo, data_hora: deCampo(f.data_hora), local: f.local.trim() || null,
      descricao: f.descricao.trim() || null, valor: f.valor ? Number(f.valor.replace(",", ".")) : null,
      vagas_c: Number(f.vagas_c) || 0, vagas_d: Number(f.vagas_d) || 0,
      abertura_clube: deCampo(f.abertura_clube), abertura_geral: deCampo(f.abertura_geral),
      encerramento: deCampo(f.encerramento), link_externo: f.link_externo.trim() || null, ativo: f.ativo,
    };
    const { error } = torneio
      ? await supabase.from("torneios").update(linha).eq("id", torneio.id)
      : await supabase.from("torneios").insert(linha);
    setSalvando(false);
    if (error) return aviso("Não deu para salvar: " + error.message);
    await aoSalvar(torneio ? "Torneio atualizado" : "Torneio cadastrado");
  }

  const campo = "w-full rounded-xl border-2 border-azul/15 bg-white px-3 py-2 text-azul outline-none focus:border-laranja";
  const rotulo = "mb-1 block text-xs font-bold uppercase tracking-wider text-azul/70";

  return (
    <form onSubmit={salvar} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-extrabold text-azul">{torneio ? "Editar torneio" : "Novo torneio"}</h2>
        <button type="button" onClick={aoFechar} className="text-sm font-bold text-azul/60 hover:text-azul">Voltar</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="md:col-span-2"><span className={rotulo}>Nome *</span><input className={campo} value={f.nome} onChange={set("nome")} placeholder="Super 8 BT Delas — Janeiro" /></label>
        <label><span className={rotulo}>Tipo</span>
          <select className={campo} value={f.tipo} onChange={set("tipo")}>
            <option value="super8">Super 8 BT Delas</option>
            <option value="outro">Outro torneio</option>
          </select>
        </label>
        <label><span className={rotulo}>Dia e hora do torneio *</span><input type="datetime-local" className={campo} value={f.data_hora} onChange={set("data_hora")} /></label>
        <label><span className={rotulo}>Local</span><input className={campo} value={f.local} onChange={set("local")} placeholder="Top Sports Academy" /></label>
        <label><span className={rotulo}>Inscrição (R$)</span><input className={campo} value={f.valor} onChange={set("valor")} placeholder="30" /></label>
        <label><span className={rotulo}>Vagas Cat. C</span><input type="number" className={campo} value={f.vagas_c} onChange={set("vagas_c")} /></label>
        <label><span className={rotulo}>Vagas Cat. D</span><input type="number" className={campo} value={f.vagas_d} onChange={set("vagas_d")} /></label>
        <label><span className={rotulo}>Abertura para o Clube</span><input type="datetime-local" className={campo} value={f.abertura_clube} onChange={set("abertura_clube")} /><span className="mt-1 block text-xs text-azul/60">Vazio = sem inscrição pelo Clube.</span></label>
        <label><span className={rotulo}>Abertura geral</span><input type="datetime-local" className={campo} value={f.abertura_geral} onChange={set("abertura_geral")} /><span className="mt-1 block text-xs text-azul/60">Vazio = 24h depois da abertura do Clube.</span></label>
        <label><span className={rotulo}>Encerramento das inscrições</span><input type="datetime-local" className={campo} value={f.encerramento} onChange={set("encerramento")} /><span className="mt-1 block text-xs text-azul/60">Vazio = até a hora do torneio.</span></label>
        <label><span className={rotulo}>Link externo</span><input className={campo} value={f.link_externo} onChange={set("link_externo")} placeholder="Para torneios de outras organizações" /></label>
        <label className="md:col-span-2"><span className={rotulo}>Descrição / regulamento</span><textarea rows={3} className={campo} value={f.descricao} onChange={set("descricao")} /></label>
      </div>
      <label className="flex items-center gap-2 text-sm font-bold text-azul"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Visível no Clube</label>
      <div className="flex gap-3">
        <button type="submit" disabled={salvando} className="rounded-full bg-azul px-6 py-3 font-bold text-white disabled:opacity-50">{salvando ? "Salvando…" : "Salvar"}</button>
        <button type="button" onClick={aoFechar} className="rounded-full border-2 border-azul/15 px-6 py-3 font-bold text-azul">Cancelar</button>
      </div>
    </form>
  );
}
