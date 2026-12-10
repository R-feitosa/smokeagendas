import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { IconeDocumento } from '../../components/Icones'
import { SubAbasImoveis } from '../../components/SubAbasImoveis'
import { listarContratos, listarModelos, type ContratoResumo } from '../../lib/contratos/api'
import type { Modelo } from '../../lib/contratos/modelo'
import { semTabelasDeApartamentos } from '../../lib/api'

const dataBr = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Aba Contratos: escolher o molde e ver os contratos já feitos pela equipe. */
export function Contratos() {
  const [modelos, setModelos] = useState<Modelo[] | null>(null)
  const [lista, setLista] = useState<ContratoResumo[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')

  useEffect(() => {
    Promise.all([listarModelos(), listarContratos()])
      .then(([m, c]) => {
        setModelos(m)
        setLista(c)
      })
      .catch((e) =>
        setErro(semTabelasDeApartamentos(e) ? 'Os contratos ainda não existem no servidor (falta aplicar a migration 0024_contratos).' : 'Não foi possível carregar os contratos.'),
      )
  }, [])

  const filtrados = useMemo(() => {
    const q = semAcento(busca.trim())
    if (!lista || !q) return lista ?? []
    return lista.filter((c) => semAcento(`${c.titulo} ${c.modelo_nome} ${c.criado_por_nome ?? ''}`).includes(q))
  }, [lista, busca])

  return (
    <section className="ct">
      <SubAbasImoveis atual="contratos" />
      <h2>Contratos</h2>
      <p className="sub">Escolha o molde, digite os dados do novo cliente e envie o PDF pelo WhatsApp.</p>
      {erro && <p className="erro">{erro}</p>}
      {!modelos && !erro && <p className="vazio">Carregando…</p>}

      {modelos && (
        <>
          <h3 className="painel__secao">Fazer contrato</h3>
          {modelos.length === 0 ? (
            <p className="vazio">Nenhum molde cadastrado ainda.</p>
          ) : (
            <ul className="ct-moldes">
              {modelos.map((m) => (
                <li key={m.id}>
                  <Link to={`/contratos/novo?modelo=${m.chave}`} className="ct-molde">
                    <span className="ct-molde__icone" aria-hidden="true">
                      <IconeDocumento tamanho={20} />
                    </span>
                    <span className="ct-molde__texto">
                      <strong>{m.nome}</strong>
                      {m.descricao && <small>{m.descricao}</small>}
                    </span>
                    <span className="ct-molde__seta" aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h3 className="painel__secao">Feitos · {lista?.length ?? 0}</h3>
          {lista && lista.length > 6 && (
            <input className="busca" type="search" placeholder="Buscar por nome, imóvel ou molde" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar contrato" />
          )}
          {lista?.length === 0 && <p className="vazio">Nenhum contrato feito ainda.</p>}
          {lista && lista.length > 0 && filtrados.length === 0 && <p className="vazio">Nada encontrado para “{busca}”.</p>}
          <ul className="vist-lista">
            {filtrados.map((c) => (
              <li key={c.id}>
                <Link to={`/contratos/${c.id}`} className={`vist-item ${c.enviado_em ? 'vist-item--concluida' : ''}`}>
                  <span className="vist-item__texto">
                    <strong>{c.titulo}</strong>
                    <small>
                      {dataBr(c.criado_em)}
                      {c.criado_por_nome ? ` · ${c.criado_por_nome}` : ''}
                    </small>
                  </span>
                  <span className="vist-item__selo">{c.enviado_em ? 'Enviado' : 'Enviar'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
