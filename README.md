# Mister Pro

App: https://juliomcm-tech.github.io/mister-pro/

Simulação de um **apostador profissional**:

- **Preço justo**: odds da Pinnacle sem a margem (via OddsPapi).
- Compara com as odds da **Betano** (a casa licenciada em Portugal que a OddsPapi tem).
- Só "aposta" (simulação, banca de 100 €) quando a Betano paga pelo menos 2% acima do justo. Valor apostado: ¼ de Kelly, no máximo 3% da banca.
- **Fiscal**: mostra a odd mínima justa das seleções de futebol do Mister Boss (Zé) e do Mister Mi.

Ficheiros: `index.html` (a app), `sw.js`, `manifest.webmanifest`, ícones, `boneco.webp`/`cara.webp`, `outfit.woff2`.
Robô: `robo/pro.mjs` (+ `robo/lib.mjs`, testes em `tests/`), corre às 9h e às 17h (`.github/workflows/pro.yml`) e grava no ramo `dados`.
Gasta ~7 pedidos por dia dos 250 grátis por mês; corta a ronda da tarde se o mês apertar.

A chave da OddsPapi fica só em *Settings → Secrets and variables → Actions* (`ODDSPAPI_KEY`), nunca no código.

Não aposta dinheiro real. +18 · Joga com responsabilidade. © 2026 Júlio Melo

## Regras congeladas (5 de dezembro de 2026)

Estas regras ficam fixas até à revisão de **5 de janeiro de 2027**. Não se afinam ao sabor dos resultados: só depois, com os dados de dezembro para afinar e os de janeiro para testar às cegas.

- **Preço justo:** odds da Pinnacle sem a margem (proporcional). A dupla hipótese justa sai do 1X2. Mercados: 1X2, dupla hipótese, mais/menos de 1,5 · 2,5 · 3,5 golos.
- **Casas em que o Pro aposta:** Betano (feed .pt). A Bwin (feed internacional) fica só em estudo até se confirmar que bate certo com o bwin.pt.
- **Aposta só se:** odd da casa × probabilidade justa − 1 ≥ **2%**; probabilidade justa entre **20% e 95%**; jogo a começar entre **30 min e 48 h** depois; no máximo **1 aposta por jogo** (a de mais valor).
- **Quanto:** ¼ de Kelly sobre a banca simulada (início 100 €), no máximo **3%** da banca, mínimo 0,50 €.
- **Ligas:** Liga Portugal, Liga Portugal 2, Premier League, Championship, LaLiga, Serie A, Bundesliga, Ligue 1, Liga dos Campeões, Liga Europa.
- **Rondas:** 9h07 (Pinnacle + Betano + Bwin), 17h07 (Pinnacle para o fecho, só com apostas por começar), 1h07 e 13h07 só conferir. Hora UTC, marcadas pelo relógio (`relogio.yml`).
- **Como se avalia:** CLV (odd apanhada × probabilidade justa de fecho − 1), ROI, número de apostas e calibração das probabilidades justas, a partir do arquivo mensal (`dados/arquivo/AAAA-MM.json`).
