'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/clube/supabase'
import { useSessao } from '@/lib/clube/sessao'
import { Aviso, Botao, Carregando, Rotulo } from '@/components/clube/ui'

type Torneio = {
  id: string
  nome: string
  tipo: string
  data_hora: string
  local: string | null
  descricao: string | null
  valor: number | null
  vagas_c: number
  vagas_d: number
  restam_c: number
  restam_d: number
  abertura_clube: string | null
  abertura_geral: string | null
  fase: 'em_breve' | 'clube' | 'geral' | 'encerrado' | 'sem_inscricao'
  link_externo: string | null
  minha_categoria: string | null
  meu_status: string | null
}

const FUSO = 'America/Maceio'

function dataHora(iso: string) {
  const d = new Date(iso)
  const dia = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: FUSO })
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO })
  return `${dia.charAt(0).toUpperCase() + dia.slice(1)}, às ${hora.replace(':00', 'h')}`
}

function falta(iso: string, agora: number) {
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - agora) / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const seg = s % 60
  return d > 0 ? `${d}d ${h}h ${m}min` : `${h}h ${String(m).padStart(2, '0')}min ${String(seg).padStart(2, '0')}s`
}

function traduz(msg: string) {
  if (msg.includes('ja_inscrita')) return 'Você já está inscrita neste torneio.'
  if (msg.includes('sem_whatsapp')) return 'Cadastre seu WhatsApp no Perfil antes de se inscrever.'
  if (msg.includes('inscricoes_fechadas')) return 'As inscrições ainda não abriram.'
  if (msg.includes('inscricoes_encerradas')) return 'As inscrições deste torneio já encerraram.'
  if (msg.includes('sem_perfil')) return 'Seu perfil do Clube não foi encontrado. Saia e entre de novo.'
  return 'Não foi possível fazer a inscrição. Tente de novo.'
}

export default function Torneios() {
  const [lista, setLista] = useState<Torneio[] | null>(null)
  const [agora, setAgora] = useState(Date.now())

  const carregar = useCallback(async () => {
    const { data } = await supabase.rpc('torneios_clube')
    setLista((data as Torneio[]) ?? [])
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  // relógio para a contagem regressiva; recarrega quando uma fase vira
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const vira = (lista ?? []).some((t) =>
      [t.abertura_clube, t.abertura_geral].some((x) => x && Math.abs(new Date(x).getTime() - agora) < 1000)
    )
    if (vira) carregar()
  }, [agora, lista, carregar])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-black text-white">Torneios</h1>
        <p className="text-sm text-white/90">Quem é do Clube se inscreve 24h antes de todo mundo. 💛</p>
      </div>

      {!lista ? (
        <Carregando />
      ) : lista.length === 0 ? (
        <div className="rounded-[28px] bg-[#2A2A9E] p-8 text-center text-white ring-4 ring-[#F7C948]">
          <div className="text-5xl">🏆</div>
          <p className="mt-3 font-black">Nenhum torneio marcado por enquanto.</p>
          <p className="mt-1 text-sm text-white/80">Assim que o próximo Super 8 for anunciado, ele aparece aqui.</p>
        </div>
      ) : (
        lista.map((t) => <CardTorneio key={t.id} t={t} agora={agora} aoInscrever={carregar} />)
      )}
    </div>
  )
}

function CardTorneio({ t, agora, aoInscrever }: { t: Torneio; agora: number; aoInscrever: () => Promise<void> }) {
  const { perfil } = useSessao()
  const [cat, setCat] = useState<'C' | 'D'>(perfil?.categoria === 'D' ? 'D' : 'C')
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)

  async function inscrever() {
    setMsg(null)
    setEnviando(true)
    const { data, error } = await supabase.rpc('inscrever_no_torneio', { p_torneio: t.id, p_cat: cat })
    setEnviando(false)
    if (error) return setMsg({ tipo: 'erro', texto: traduz(error.message) })
    setMsg({
      tipo: 'ok',
      texto:
        data === 'espera'
          ? 'As vagas acabaram e você entrou na lista de espera. Avisamos se abrir vaga.'
          : 'Vaga garantida! A organização vai te chamar no WhatsApp para o pagamento.',
    })
    await aoInscrever()
  }

  const restam = cat === 'C' ? t.restam_c : t.restam_d
  const podeInscrever = t.fase === 'clube' || t.fase === 'geral'

  return (
    <div className="overflow-hidden rounded-[28px] bg-white shadow-lg">
      <div className="bg-[#2A2A9E] px-5 py-4 text-white">
        <Rotulo>{t.tipo === 'super8' ? 'Super 8 BT Delas' : 'Torneio'}</Rotulo>
        <h2 className="mt-1 text-xl font-black">{t.nome}</h2>
        <p className="text-sm text-white/90">{dataHora(t.data_hora)}</p>
        {t.local && <p className="text-sm text-white/80">📍 {t.local}</p>}
      </div>

      <div className="space-y-3 px-5 py-4 text-[#2A2A9E]">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {t.vagas_c > 0 && (
            <span>
              🎾 <b>{t.restam_c}</b> de {t.vagas_c} vagas na Cat. C
            </span>
          )}
          {t.vagas_d > 0 && (
            <span>
              🎾 <b>{t.restam_d}</b> de {t.vagas_d} vagas na Cat. D
            </span>
          )}
          {t.valor != null && (
            <span>
              💰 Inscrição <b>R$ {Number(t.valor).toFixed(2).replace('.', ',')}</b>
            </span>
          )}
        </div>
        {t.descricao && <p className="whitespace-pre-line text-sm text-gray-600">{t.descricao}</p>}

        {t.meu_status ? (
          <Aviso tipo={t.meu_status === 'espera' ? 'info' : 'ok'}>
            {t.meu_status === 'espera'
              ? `Você está na lista de espera da Cat. ${t.minha_categoria}.`
              : t.meu_status === 'pago'
                ? `Inscrição confirmada na Cat. ${t.minha_categoria}. Até lá! 🎾`
                : `Vaga garantida na Cat. ${t.minha_categoria}. Falta o pagamento.`}
          </Aviso>
        ) : t.fase === 'em_breve' && t.abertura_clube ? (
          <div className="rounded-2xl bg-[#FBF0C9] p-4 text-center">
            <Rotulo escuro>Inscrições do Clube abrem em</Rotulo>
            <div className="mt-1 text-2xl font-black text-[#FF6A1A]">{falta(t.abertura_clube, agora)}</div>
            <p className="mt-1 text-xs text-gray-600">{dataHora(t.abertura_clube)} · horário de Maceió</p>
          </div>
        ) : podeInscrever ? (
          <div className="space-y-3">
            {t.fase === 'clube' && t.abertura_geral && (
              <Aviso tipo="info">
                ⭐ Prioridade do Clube: só atletas cadastradas até {dataHora(t.abertura_geral)}. Depois abre para todas.
              </Aviso>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(['C', 'D'] as const)
                .filter((c) => (c === 'C' ? t.vagas_c : t.vagas_d) > 0)
                .map((c) => (
                  <button
                    key={c}
                    onClick={() => setCat(c)}
                    className={`rounded-2xl border-2 py-3 font-black ${
                      cat === c ? 'border-[#2A2A9E] bg-[#FBF0C9]' : 'border-gray-200 bg-white'
                    }`}
                  >
                    Categoria {c}
                  </button>
                ))}
            </div>
            {!perfil?.whatsapp && (
              <Aviso>
                Para se inscrever, cadastre seu WhatsApp no <Link href="/clube/perfil" className="underline">Perfil</Link>.
              </Aviso>
            )}
            <Botao onClick={inscrever} carregando={enviando} disabled={!perfil?.whatsapp}>
              {restam > 0 ? `Garantir minha vaga na Cat. ${cat}` : `Entrar na lista de espera da Cat. ${cat}`}
            </Botao>
          </div>
        ) : t.link_externo ? (
          <a href={t.link_externo} target="_blank" rel="noreferrer" className="block">
            <Botao variante="laranja">Ver inscrição no site do torneio</Botao>
          </a>
        ) : (
          <p className="text-sm text-gray-500">Inscrições encerradas.</p>
        )}

        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
    </div>
  )
}
