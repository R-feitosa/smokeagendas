# Teste da skill `ui-taste` (Uizze) — auditoria de UI, só leitura

**Data:** 02/12/2026 · **Branch:** `claude/teste-skill-uizze` · **Revisão auditada:** `80e7a3f` (mesma da produção)
**Skill:** `ui-taste` v0.3.0, instalada com `npx skills@1.9.1 add https://uizze.sh/ --skill ui-taste --agent claude-code`
**Roteiro seguido:** `reference/audit.md` da skill (auditoria técnica, sem correções)

## Segurança da skill (verificado antes de instalar)
- 26 arquivos; todos conferem com `CHECKSUMS.sha256`; instalados idênticos ao pacote baixado e auditado.
- Só texto (playbooks Markdown, Apache-2.0, derivados de `pbakaus/impeccable`) + 1 script `scripts/verify-visual-evidence.mjs` que **só lê arquivos locais** (node:fs/crypto/path) — sem rede, sem executar código do projeto.
- Sem instruções para instalar pacotes, mudar permissões ou enviar dados; o “Uizze MCP” pago é opcional e **não** foi instalado/conectado.

## Cobertura
| Item | Detalhe |
|---|---|
| Telas | Nova OS · OS aberta (bloco Fechar, gastos “Sim”) · Nova vistoria básica · Vistoria básica |
| Ambiente | build local (`vite preview`), Chromium do Playwright, dados de exemplo (sem tocar dados reais) |
| Tamanhos | 390×844 (celular), 320×640 (estreito/reflow), 1366×900 (computador) |
| Entrada | ponteiro emulado + teclado (Tab, 15 paradas por tela); **toque real não testado** |

## Resultado por dimensão
1. **Acessibilidade** — campos com rótulo: ✅ todos · botões de ícone com nome acessível: ✅ · foco visível: ✅ (1 candidato descartado, ver abaixo) · contraste do texto: ✅ (1 candidato descartado) · alvos de toque: ⚠️ ver P2.
2. **Desempenho** — *não avaliado com medição* (sem profiler/rede/aparelho real). Sem erros de execução em nenhuma tela.
3. **Tema/consistência** — usa os tokens do app (`--cor`, `--borda`, `--ok`, `--erro`); app só tem tema claro (não penalizado).
4. **Responsivo** — sem rolagem horizontal em 320, 390 e 1366 px. ✅
5. **Integridade** — regras visíveis batem com o banco (botões “Fechar OS” e “Concluir vistoria” travados até cumprir os requisitos). ✅

## Achados
**Nenhum P0 ou P1.**

| Prio | Achado | Onde | Impacto | Correção mínima |
|---|---|---|---|---|
| P2 (suspeita) | Botões de texto baixos para toque: “trocar” 38×16 px e “+ outro gasto” 84×16 px | `OsDetalhe.tsx` (Apartamento), `OsGastos.tsx` | No celular, fáceis de errar o toque. Provavelmente passam o mínimo WCAG 2.5.8 pela exceção de espaçamento, mas ficam bem abaixo dos 44 px recomendados | `padding: 10px 4px` (ou `min-height: 44px`) em `.os-basica__link` |
| P3 | Links “← voltar” com 17–20 px de altura | todas as telas com `.voltar` / `.vist__voltar` | Pequenos para toque; padrão já usado no app todo | `display:inline-block; padding:8px 0` |

**Descartados após conferência (falsos positivos da varredura automática):**
- Contraste do “✕” sobre foto: o botão tem fundo `rgba(17,24,39,.7)` (escuro), a varredura assumiu fundo branco.
- Foco do campo de data: o Chromium destaca o segmento interno (dia/mês), não o contorno do campo.

## Próximos passos sugeridos
1. Aplicar as duas correções P2/P3 (só CSS) e repetir esta auditoria.
2. Testar toque em aparelho real (não coberto aqui).
