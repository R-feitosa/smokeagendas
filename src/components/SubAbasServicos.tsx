import { NavLink } from 'react-router-dom'

const CHAVE = 'agenda.subaba.servicos'

/** Para onde a aba "Vistoria/OS" leva: a última sub-aba usada neste aparelho. */
export function ultimaSubAba(): string {
  try {
    return localStorage.getItem(CHAVE) === 'os' ? '/os' : '/vistorias'
  } catch {
    return '/vistorias'
  }
}

function lembrar(v: 'vistorias' | 'os') {
  try {
    localStorage.setItem(CHAVE, v)
  } catch {
    // sem armazenamento: volta sempre para Vistorias
  }
}

/** Aba Vistoria/OS: as duas listas no mesmo lugar, separadas por um seletor no topo. */
export function SubAbasServicos({ atual }: { atual: 'vistorias' | 'os' }) {
  lembrar(atual)
  return (
    <nav className="subabas" aria-label="Vistoria ou Ordem de Serviço">
      <NavLink to="/vistorias" className={atual === 'vistorias' ? 'active' : ''} onClick={() => lembrar('vistorias')}>
        Vistorias
      </NavLink>
      <NavLink to="/os" className={atual === 'os' ? 'active' : ''} onClick={() => lembrar('os')}>
        Ordens de Serviço
      </NavLink>
    </nav>
  )
}
