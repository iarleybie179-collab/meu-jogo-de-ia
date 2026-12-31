# Reformulação Cinematográfica da Tela de Carregamento — Draven

Esta atualização substitui a deformação simples anterior por uma sequência cinematográfica real em tempo de execução, na qual Draven executa uma coreografia articulada em cinco etapas com espada flamejante, física de capa ao vento e cenário reativo — tudo rigorosamente sincronizado ao carregamento real em três etapas (`40%`, `75%` e `100%`) sem alterar a arte original do personagem, a espadinha de progresso nem o menu principal.

---

## Decisões Confirmadas pelo Usuário

> [!IMPORTANT]
> As preferências abaixo foram confirmadas na etapa de alinhamento e governam toda a implementação visual e técnica da sequência.

- **Preservação com Articulação Real**: Camadas articuladas recortadas diretamente da arte original de Draven, com reconstrução limpa do fundo atrás das partes móveis para evitar duplicação ou distorção de rosto e armadura.
- **Sincronização com o Progresso**: As 5 etapas avançam junto ao progresso real de carregamento e congelam exatamente no quadro atual durante as pausas visíveis de `40%` e `75%`, retomando do mesmo ponto sem reiniciar.
- **Intensidade do Momento Épico**: Equilibrada — onda de energia vermelha sutil e impactante, rajada de vento na capa e névoa, faíscas elevadas e reflexos dinâmicos da lâmina na armadura e nuvens.
- **Integridade Absoluta do Restante do Jogo**: A espadinha flamejante do canto inferior direito, a barra de progresso (`CARREGANDO...`), o menu principal, os personagens e a sequência de introdução ao iniciar a história permanecem intactos.

---

## 1. Visão Geral e Conceito

- **O que o jogador vivencia**: Ao abrir o jogo, a tela horizontal 16:9 de Draven surge imediatamente com vida cinematográfica. Em vez de permanecer apenas respirando de forma sutil, o cavaleiro se concentra, empunha sua espada larga, ergue a lâmina em chamas acima da cabeça invocando energia vermelha sob a lua escarlate e assume uma postura firme de combate antes da transição suave para o menu principal.
- **Público e Contexto**: Jogadores na inicialização do RPG de fantasia sombria, criando impacto imediato desde o primeiro segundo de carregamento real de fontes, artes e motor de jogo.
- **Valor Principal**: Transformar o tempo de espera em uma apresentação épica digna de um guerreiro lendário, mantendo resposta fiel às etapas técnicas reais do carregamento e zero perda da identidade visual original.

---

## 2. Experiência do Usuário e Design Visual

### Coreografia em 5 Etapas Sincronizada ao Carregamento

1. **Etapa 1 — Preparação (`0% → ~22%`)**
   - Draven parte exatamente da sua pose original sobre o muro de pedra.
   - A cabeça abaixa suavemente em sinal de concentração, a manopla aperta o cabo da espada, o tronco realiza uma leve transferência de peso e a capa começa a responder à brisa noturna.
2. **Etapa 2 — Levantando a espada (`~22% → ~58%`, atravessando a pausa de `40%`)**
   - Ombro, cotovelo e pulso articulam-se com inércia natural para erguer o braço direito e a espada larga em arco acima da cabeça.
   - Conforme a lâmina sobe, as chamas vermelhas e alaranjadas acendem com intensidade crescente deixando um rastro curvo de fogo e partículas incandescentes.
   - **Trava em `40%`**: Ao atingir `40%`, toda a cena (braço erguendo a espada, rastro de fogo, capa, névoa, nuvens, tochas e a espadinha do canto inferior direito) congela no quadro exato e retoma exatamente desse mesmo ponto ao iniciar a etapa seguinte.
3. **Etapa 3 — Momento épico (`~58% → 75%`)**
   - Draven mantém a espada erguida em direção ao céu e à lua vermelha.
   - Uma aura escarlate envolve a lâmina, faíscas e brasas multiplicam-se ao redor, uma rajada de vento sacode fortemente a capa e o estandarte à esquerda, e uma onda sutil de energia avermelhada se expande enquanto reflexos dinâmicos iluminam a armadura e as nuvens próximas.
   - **Trava em `75%`**: Ao alcançar `75%`, o Momento Épico congela perfeitamente no quadro atual (com energia, capa ao vento e fogo suspensos no tempo) até o término da pausa, retomando sem saltos para a descida.
4. **Etapa 4 — Posição de combate (`75% → ~93%`)**
   - Draven abaixa a espada lentamente com peso real, encaixando-a junto ao corpo em postura firme e ameaçadora de combate, com a lâmina ainda em chamas e a capa ondulando continuamente.
5. **Etapa 5 — Continuação e Transição (`~93% → 100%`)**
   - Sustenta a postura de combate por um breve instante estável e realiza um retorno suave de relaxamento enquanto a tela atinge `100%`, dissolvendo de forma fluida para o menu principal.

### Identidade Visual, Paleta e Tipografia

- **Direção Estética**: Fantasia sombria gótica 2.5D fiel à pintura original.
- **Orçamento Cromático (60-30-10)**:
  - *60% Fundo Atmosférico*: Céu noturno profundo (`#050408`), sombras de ruínas e muralha de pedra.
  - *30% Elementos Estruturais*: Aço escuro da armadura, castelo distante iluminado por janelas quentes e moldura da barra de progresso.
  - *10% Acento Focal*: Vermelho carmesim da lua, capa e energia (`#991b1b` / `#ef4444`), laranja incandescente das chamas (`#f97316`) e dourado antigo (`#f0d494`) na tipografia de progresso.
- **Tipografia e Legibilidade**: Título de estado em fonte display serifada medieval (`Cinzel` / `font-display`) em caixa alta espaçada, pareada com numerais tabulares (`tabular-nums`) para a porcentagem (`0%` → `100%`) sobre vinheta local de contraste garantindo leitura nítida sem poluir o cenário.
- **Espadinha e Barra Inferiores Direitas**: Mantidas exatamente como estão no canto inferior direito (`CARREGANDO...`, barra com ponta de lança, porcentagem e espada vertical envolta em chamas), compartilhando exatamente o mesmo relógio de congelamento/retomada das etapas.

---

## 3. Decisões de Produto e Compromissos (Trade-Offs)

- **Decisão 1 — Rig 2D Articulado por Recorte da Arte Original vs. Deformação de Malha Única**
  - *Abordagem Escolhida*: Separar em tempo de carregamento a imagem original em placa de fundo reconstruída (preenchendo céu, arcos e pedra atrás da silhueta móvel) + camadas hierárquicas com pivôs reais (quadril/botas fixas na pedra, tronco, cabeça/cabelo, braço superior, antebraço/manopla, espada larga e malha de capa segmentada).
  - *Por quê*: Uma deformação simples de imagem única jamais conseguiria erguer o braço acima da cabeça sem esticar a armadura, distorcer o rosto ou deixar uma "sombra dupla" da espada parada no fundo. O recorte articulado preserva 100% do traço, rosto e armadura originais com movimento anatômico limpo.
  - *Alternativas Descartadas*: Substituir o personagem por modelo 3D procedural (alteraria a aparência e rosto originais) ou gerar nova imagem estática (proibido pelo requisito de animação real).

- **Decisão 2 — Mapeamento Direto às Etapas de Carregamento + Relógio Único Congelável**
  - *Abordagem Escolhida*: Derivar a progressão principal da coreografia diretamente do progresso contínuo exibido (`0% → 100%`), enquanto todas as simulações contínuas (fogo da espada na mão, rastros, ondas da capa, nuvens, névoa, tochas, braseiro e a espadinha inferior direita) avançam estritamente pelo mesmo acumulador de tempo que é interrompido durante as pausas de `40%` e `75%`.
  - *Por quê*: Garante sincronização matemática sem risco de dessincronia: quando a barra para em `40%` ou `75%`, absolutamente toda a cena congela no mesmo milissegundo e retoma exatamente de onde parou.

- **Decisão 3 — Iluminação e Efeitos Reativos em Camadas Aditivas**
  - *Abordagem Escolhida*: Calcular em cada quadro a posição real da guarda e da ponta da lâmina de Draven no espaço da tela para emitir chamas dinâmicas ao longo da lâmina, rastro de arco no movimento de subida, faíscas no pico, onda de choque sutil no Momento Épico e reflexos aditivos vermelhos na armadura e nuvens superiores.
  - *Por quê*: Dá peso físico e tridimensionalidade à cena 2.5D sem depender de luzes pesadas de pós-processamento ou apagar os detalhes escuros do castelo.

---

## 4. Arquitetura Técnica e Estratégia de Estado

### Diagrama de Arquitetura e Fluxo de Sincronização

```
┌───────────────────────────────────────────────────────────────────────────┐
│                 CARREGADOR REAL EM 3 ETAPAS (0% -> 40% -> 75% -> 100%)    │
│  Etapa 1: Artes, Fontes e Retratos ──► Trava 40%                          │
│  Etapa 2: Kits de Sprites de Heróis ─► Trava 75%                          │
│  Etapa 3: Prontidão do Motor ────────► Conclusão 100% ─► Menu Principal   │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ (Emite shownProgress + estado ativo/pausa)
                                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                 RELÓGIO MESTRE SINCRONIZADO (animTime)                    │
│   • Avança apenas em STAGE_1, STAGE_2, STAGE_3                            │
│   • Congela no último quadro exato em PAUSE_40, PAUSE_75 e DONE           │
└───────┬───────────────────────┬───────────────────────────┬───────────────┘
        │                       │                           │
        ▼                       ▼                           ▼
┌───────────────────┐ ┌───────────────────────┐ ┌───────────────────────────┐
│ CENÁRIO REATIVO   │ │ RIG ARTICULADO DRAVEN │ │ UI CANTO INFERIOR DIREITO │
│ • Placa limpa bg  │ │ • Pernas fixas pedra  │ │ • Barra CARREGANDO...     │
│ • Lua verm. fixa  │ │ • Tronco + Cabeça     │ │ • Espadinha vertical      │
│ • Nuvens/Névoa    │ │ • Braço->Antebr->Mão  │ │ • Chamas + Brasas         │
│ • Tochas + Vento  │ │ • Espada + Fogo/Rastro│ │   (Totalmente preservada) │
│ • Onda + Reflexos │ │ • Capa física vento   │ │                           │
└───────────────────┘ └───────────────────────┘ └───────────────────────────┘
```

### Modelo de Estado e Cinemática Articulada

- **Preparação de Camadas em Memória (Startup único sobre a imagem original)**:
  - Uma rotina de decomposição offscreen lê a imagem original de Draven e gera texturas/sprites com bordas suaves:
    1. *Cenário Limpo*: Fundo completo com preenchimento contextual das áreas atrás da capa direita/esquerda, braço e espada em repouso para impedir fantasmas visuais durante o movimento.
    2. *Membros Articulados*: Base inferior/botas (ancoradas no muro), tronco com armadura peitoral, cabeça com cabelo (pivô no pescoço), braço superior direito (pivô no ombro), antebraço com manopla (pivô no cotovelo) e espada larga completa (pivô na empunhadura), todos com sobreposição natural nas articulações.
    3. *Malha de Tecido (Capa e Estandarte)*: Recorte das asas da capa vermelha e do estandarte esquerdo para deformação contínua em faixas com ondas de vento proporcionais à rajada da cena.
- **Avaliação de Pose por Quadro (`PoseEvaluator`)**:
  - Recebe `shownProgress` e gera ângulos suavizados por curvas *ease-in-out* com antecipação e assentamento (sem movimento robótico) para inclinação de cabeça, inclinação de tronco, elevação de ombro, flexão de cotovelo, rotação de pulso/espada, fator de rajada de vento e intensidade da aura vermelha.
- **Sistema de Partículas e Iluminação Vinculado à Lâmina**:
  - A cada quadro, a matriz hierárquica fornece as coordenadas exatas de tela da guarda e da ponta da espada de Draven, alimentando:
    - Línguas de fogo aderidas ao eixo rotacionado da lâmina;
    - Rastro luminoso em arco durante a subida;
    - Emissores de brasas e faíscas no Momento Épico;
    - Gradientes aditivos de reflexo carmesim sobre o peitoral/ombreira e sobre as nuvens acima;
    - Onda de energia circular centrada na espada no ápice da Etapa 3.
- **Garantia de Congelamento e Retomada**:
  - Nenhum temporizador paralelo (`setInterval` ou CSS animation independente) dirige a cena de Draven ou o cenário: todas as velocidades multiplicam por `dt` apenas quando `loadingStageRef` está em fase ativa (`STAGE_1`, `STAGE_2` ou `STAGE_3`), garantindo que a pausa em `40%` e `75%` trave cada partícula, chama, nuvem e articulação no quadro exato e retome sem saltos.
