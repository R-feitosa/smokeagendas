import { NavLink } from 'react-router-dom'
import { useTemEstoque } from '../hooks/useTemEstoque'

/** Aba Imóveis: ocupação, contratos e (para o grupo do Saulo) o estoque, separados por um seletor no topo. */
export function SubAbasImoveis({ atual }: { atual: 'apartamentos' | 'contratos' | 'estoque' }) {
  const estoque = useTemEstoque()
  return (
    <nav className={`subabas ${estoque ? 'subabas--3' : ''}`} aria-label="Apartamentos, Contratos ou Estoque">
      <NavLink to="/apartamentos" className={atual === 'apartamentos' ? 'active' : ''} end>
        Apartamentos
      </NavLink>
      <NavLink to="/contratos" className={atual === 'contratos' ? 'active' : ''} end>
        Contratos
      </NavLink>
      {estoque && (
        <NavLink to="/estoque" className={atual === 'estoque' ? 'active' : ''} end>
          Estoque
        </NavLink>
      )}
    </nav>
  )
}
