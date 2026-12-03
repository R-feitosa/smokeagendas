# /brag (slim) — Agenda por Voz

**O que é:** PWA de celular em que a pessoa fala um compromisso e o app agenda e avisa; o mesmo app controla apartamentos (vago/ocupado), vistorias e ordens de serviço.
**Para quem:** a equipe que administra os imóveis do escritório (Feitosa 1, Feitosa 2, escritório).
**Diferencial:** voz → lembrete em segundos; OS que **só fecha com a foto do problema resolvido** e o gasto informado; tudo arquivado com fotos e PDF.
**Afirmação mais forte:** "OS só fecha com prova."
**Gancho visual:** botão de microfone + frase sendo transcrita.
**Tom:** `app-store` com contenção de `polished` (é ferramenta de trabalho, não piada). PT-BR.
**Legenda:** "Fala o compromisso, o app agenda. E a OS só fecha com a foto do problema resolvido."
**Formato:** landscape 1920×1080, 30 fps, 22,4 s.

## Identidade
Cores do próprio `src/styles.css`: `--cor #22357a`, `--cor-escura #121b45`, degradê `#2c4296 → #1d2d6e → #121b45`, branco da marca `#e8e8e8`, texto `#121b2c`. Fonte: Inter (o app usa a fonte do sistema; Inter é a equivalente disponível). UI real: capturas do app rodando (build de produção) em 2×.

## Dados
Todos fictícios: equipe "Carlos" e "João", OS, compromissos e gastos inventados. Nada do banco real (mocks de rede no navegador). Nomes de prédios são os do próprio app.

## Música
`happy-beats-business-moves-vol-10` (Sascha Ende, CC BY 4.0), 109,96 BPM → batida a cada 0,5455 s, grade a partir de 0,27 s. Cortes nas batidas; revelação final no strong beat 20,19 s. Fade-out 21,4→22,4 s. SFX: `interface/click_003` nos toques simulados, `impact/impactSoft_medium_001` nas trocas de cena, discretos sob a música.

## Storyboard (batidas b0=0,27; b5=3,01; b11=6,28; b19=10,38; b28=15,28; b35=19,10; strong 20,19)
| # | Tempo | Cena | Texto | Movimento |
|---|---|---|---|---|
| 1 | 0,00–3,01 | Gancho: tela Gravar | "Fala." → "O app agenda." | toque no microfone (0,82), pulso; balão digitando "Reunião com cliente sexta às 15h, me avisa 30 min antes" |
| 2 | 3,01–6,28 | Revelação: Visão geral | "Agenda por Voz" / "Agenda, apartamentos, vistorias e OS num app só." | celular troca para Visão geral; aviso "Lembrete salvo · sex 15:00" desliza (3,55) |
| 3 | 6,28–10,38 | Apartamentos | "Vago ou ocupado?" / "Um toque e está atualizado." | quadro; toque na unidade (7,9); folha do apto sobe (8,2) |
| 4 | 10,38–15,28 | OS | "OS só fecha com prova." / "Foto do antes, foto do resolvido e quanto custou." | Nova OS (prédio todo) → tela Fechar OS (12,56); selo "R$ 48,50" (13,64) |
| 5 | 15,28–19,10 | Arquivo + Vistoria | "Tudo registrado." / "Busca, planilha, fotos e PDF." | dois celulares entram em sequência |
| 6 | 19,10–22,37 | Encerramento | ícone + "Agenda por Voz" (20,19) / "Fale. Resolva. Registre." | revelação no strong beat; fade |

Soma: 22,37 s (dentro de 15–25 s).
