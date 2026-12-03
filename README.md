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
