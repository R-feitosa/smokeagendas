import { NavLink } from 'react-router-dom'

/** Aba Apartamentos: a ocupação e os contratos no mesmo lugar, separados por um seletor no topo. */
export function SubAbasImoveis({ atual }: { atual: 'apartamentos' | 'contratos' }) {
  return (
    <nav className="subabas" aria-label="Apartamentos ou Contratos">
      <NavLink to="/apartamentos" className={atual === 'apartamentos' ? 'active' : ''} end>
        Apartamentos
      </NavLink>
      <NavLink to="/contratos" className={atual === 'contratos' ? 'active' : ''} end>
        Contratos
      </NavLink>
    </nav>
  )
}
