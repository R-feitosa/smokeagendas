import { brl, lerValor } from '../lib/os'
import type { Gasto } from '../lib/types'
import { IconeMais } from './Icones'

/** Linha em edição: valor ainda como texto ("35,90") */
export type LinhaGasto = { descricao: string; valor: string }

export type RespostaGastos = { teve: boolean | null; linhas: LinhaGasto[] }

/** Converte o que foi digitado; devolve null se ainda falta algo para poder fechar. */
export function gastosProntos(r: RespostaGastos): { teve_gasto: boolean; gastos: Gasto[] } | null {
  if (r.teve === null) return null
  if (!r.teve) return { teve_gasto: false, gastos: [] }
  const usadas = r.linhas.filter((l) => l.descricao.trim() || l.valor.trim())
  if (!usadas.length) return null
  const gastos = usadas.map((l) => ({ descricao: l.descricao.trim(), valor: lerValor(l.valor) }))
  if (gastos.some((g) => !g.descricao || !(g.valor > 0))) return null
  return { teve_gasto: true, gastos }
}

/** "Teve algum gasto?" Não | Sim → itens (com o quê / quanto) e total. */
export function PerguntaGastos({ valor, onMudar, disabled }: { valor: RespostaGastos; onMudar: (r: RespostaGastos) => void; disabled?: boolean }) {
  const linhas = valor.linhas.length ? valor.linhas : [{ descricao: '', valor: '' }]
  const total = linhas.reduce((t, l) => t + (lerValor(l.valor) > 0 ? lerValor(l.valor) : 0), 0)
  const mudarLinha = (i: number, campo: keyof LinhaGasto, v: string) =>
    onMudar({ ...valor, linhas: linhas.map((l, j) => (j === i ? { ...l, [campo]: v } : l)) })

  return (
    <div className="gastos">
      <strong>Teve algum gasto?</strong>
      <div className="gastos__escolha" role="group" aria-label="Teve algum gasto?">
        <button type="button" disabled={disabled} aria-pressed={valor.teve === false} onClick={() => onMudar({ ...valor, teve: false })}>
          Não
        </button>
        <button type="button" disabled={disabled} aria-pressed={valor.teve === true} onClick={() => onMudar({ teve: true, linhas })}>
          Sim
        </button>
      </div>

      {valor.teve && (
        <>
          <ul className="gastos__linhas">
            {linhas.map((l, i) => {
              const v = lerValor(l.valor)
              const valorRuim = l.valor.trim() !== '' && !(v > 0)
              return (
                <li key={i}>
                  <label>
                    Com o quê
                    <input
                      value={l.descricao}
                      onChange={(e) => mudarLinha(i, 'descricao', e.target.value)}
                      placeholder="Ex.: sifão, mão de obra"
                      maxLength={200}
                      disabled={disabled}
                    />
                  </label>
                  <label className="gastos__valor">
                    Quanto (R$)
                    <input
                      value={l.valor}
                      onChange={(e) => mudarLinha(i, 'valor', e.target.value)}
                      inputMode="decimal"
                      placeholder="0,00"
                      aria-invalid={valorRuim}
                      disabled={disabled}
                    />
                  </label>
                  {linhas.length > 1 && (
                    <button
                      type="button"
                      className="gastos__tirar"
                      aria-label="Tirar este gasto"
                      disabled={disabled}
                      onClick={() => onMudar({ ...valor, linhas: linhas.filter((_, j) => j !== i) })}
                    >
                      ✕
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="gastos__rodape">
            <button
              type="button"
              className="os-basica__link"
              disabled={disabled || linhas.length >= 30}
              onClick={() => onMudar({ ...valor, linhas: [...linhas, { descricao: '', valor: '' }] })}
            >
              <IconeMais tamanho={14} /> outro gasto
            </button>
            <span>
              Total: <strong>{brl(total)}</strong>
            </span>
          </div>
        </>
      )}
    </div>
  )
}

/** Gastos de uma OS fechada (só leitura). */
export function ResumoGastos({ teve, gastos, total }: { teve: boolean | null; gastos: Gasto[]; total: number }) {
  if (teve === null) return null
  return (
    <div className="os-basica__bloco">
      <strong>Gastos</strong>
      {!teve ? (
        <p className="vazio">Não teve gasto.</p>
      ) : (
        <table className="gastos__tabela">
          <tbody>
            {gastos.map((g, i) => (
              <tr key={i}>
                <td>{g.descricao}</td>
                <td>{brl(g.valor)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Total</th>
              <th>{brl(Number(total))}</th>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  )
}
