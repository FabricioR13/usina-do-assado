# Usina dos Assados — Catálogo de demonstração (TF Solutions)

Demonstração do catálogo digital + painel da loja para a **Usina dos Assados** (churrascaria em Cachoeirinha/RS).
- **Site do cliente:** base do catálogo da Especiarias do Olimpo, com visual próprio da Usina (grafite, vermelho tijolo e bege madeira, ícones Phosphor).
- **Painel da loja:** mesmo modelo do painel do **Açaí da Bru** (pedidos ao vivo, PDV, estoque, painel do mês, entradas e saídas, relatório, avaliações, Post do dia), com as cores da Usina.

## Como abrir
- **Site:** `index.html`
- **Painel:** `admin.html` (demonstração: qualquer e-mail e a senha **1234**)

Sem Firebase: tudo fica salvo só no navegador de quem está testando (`localStorage`, chave `usina_demo_v1`).
Site e painel usam o mesmo banco, então um pedido feito no site aparece no painel na hora (com som e aviso),
e o que muda no painel (produtos, preços, pausa) aparece no site.

- `seed-usina.js`: cardápio, fretes, cupons e o histórico de 60 dias (pedidos, vendas do balcão, despesas, estoque, avaliações).
- `firebase-demo.js`: imita o Firebase (Firestore + login) no navegador, para o painel da Bru rodar sem banco.
- Para voltar ao começo: apagar os dados do site no navegador (ou mudar `VERSAO` em `seed-usina.js`).

## Seletor de planos (só na demonstração)
No topo do painel tem a barra **🥈 Prata · 🥇 Ouro · 💎 Diamante** com mensalidade e implantação, e o botão **Comparar planos**.
O que não faz parte do plano escolhido fica com cadeado, mostrando o plano que libera e o valor.

| Plano | Mensal | Implantação | Liberado no painel da demo |
|---|---|---|---|
| Prata (catálogo e pedidos no WhatsApp) | R$ 67 | R$ 197 | Pedidos (mudar etapa), produtos, categorias, configurações (horário, pausa, frete por bairro, textos) |
| Ouro (avisos, impressora e post do dia) | R$ 97 | R$ 297 | + confirmar/avisar o cliente no WhatsApp, impressora, ingredientes e adicionais, Post do dia, cupons, avaliações, Pix na mensagem |
| Diamante (balcão, estoque e relatórios) | R$ 167 | R$ 497 | + PDV, estoque, painel do mês, entradas e saídas, relatório, "Pago" indo para o caixa, motoboy, novo pedido manual |

Valores da promoção de lançamento (dez/2026). Para mudar, edite a lista `PLANOS` no começo de `planos.js`.
Recursos de cada plano conforme a seção Planos de tfsolutions.com.br.

## Cardápio
Cardápio real das artes da Usina (Frango, Gado, Suíno, Acompanhamentos e Bebidas), com os preços de dez/2026.
Fotos do Instagram da Usina. Fretes por bairro são valores de exemplo.

**Horário:** na demonstração o site aceita pedido a qualquer hora (para o cliente conseguir testar).
Na loja de verdade: sábado e domingo, 9h30 às 14h30.

**Pedidos de teste** vão para o WhatsApp da Usina (51) 99500-3885.

## Para colocar no ar de verdade
Seguir a skill `novo-catalogo-tf`: projeto Firebase próprio, trocar `firebase-demo.js` pelos scripts do Firebase
no `admin.html` e preencher o `firebaseConfig`, regras do Firestore, admins e testes de segurança.
Tirar `planos.js`/`planos.css` do `admin.html` e deixar só os recursos do plano contratado.

Site desenvolvido por TF Solutions.
