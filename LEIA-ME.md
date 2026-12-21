# Usina dos Assados — Catálogo de demonstração (TF Solutions)

Demonstração do catálogo digital + painel da loja para a **Usina dos Assados** (churrascaria em Cachoeirinha/RS),
feita a partir do catálogo da **Especiarias do Olimpo** (o modelo mais completo que funciona sem banco de dados).

## Como abrir
- **Site do cliente:** `index.html`
- **Painel da loja:** `admin.html` (senha da demonstração: **1234**)

Tudo fica salvo só no navegador de quem está testando (sem Firebase). Pode mexer à vontade:
em Ajustes › "Voltar aos dados de demonstração" tudo volta ao original.

## Seletor de planos (só na demonstração)
No topo do painel tem a barra **🥈 Prata · 🥇 Ouro · 💎 Diamante** e o botão **Comparar planos**.
Ao trocar o plano, o que não faz parte dele fica com cadeado, mostrando o plano que libera e o valor:

| Plano | Mensalidade | No painel |
|---|---|---|
| Prata (catálogo e pedidos no WhatsApp) | R$ 97/mês | Produtos, preços, fotos, categorias, informações e textos do site |
| Ouro (mais escolhido: avisos, impressora e post do dia) | R$ 147/mês | + Pedidos do site, Post do dia, tamanhos/adicionais, frete por bairro, horário, pausar pedidos, cupons |
| Diamante (balcão, estoque e relatórios) | R$ 247/mês | + PDV (Vender), Caixa, Relatório, controle de estoque |

Valores cheios da tabela da TF (sem o desconto do bairro). A implantação é combinada na proposta.
Para mudar, edite a lista `PLANOS` no começo de `planos.js`.

## Cardápio
Cardápio real das artes da Usina (Frango, Gado, Suíno, Acompanhamentos e Bebidas), com os preços de dez/2026.
Fotos do Instagram da Usina. Itens sem foto própria aparecem com a arte "Foto em breve" ou "Bebidas geladas".
Fretes por bairro são valores de exemplo (editáveis em Ajustes).

**Horário:** na demonstração o site aceita pedido a qualquer hora (para o cliente conseguir testar).
Na loja de verdade: sábado e domingo, 9h30 às 14h30 (`retiradaDias`, `teleJanelas` e `teleDias` em `dados.js`).

**Pedidos de teste** vão para o WhatsApp da Usina (51) 99500-3885.

## Para colocar no ar de verdade
Seguir a skill `novo-catalogo-tf`: projeto Firebase próprio (preencher `FIREBASE_CONFIG` em `dados.js`
e voltar os scripts do Firebase no `index.html` e no `admin.html`), regras do Firestore, admins e testes de segurança.
Tirar `planos.js` do `admin.html` e deixar só os recursos do plano contratado.

Site desenvolvido por TF Solutions.
