# Slaves Map — Aricanduva (Obramax)

> Central: **Aricanduva (Obramax)** · Gateway `1e0c1d77-1d41-4004-8be7-41328e590111` · Central ID `—` · Frequência `—`
> IPv6: `200:bc45:34ee:59da:371a:cfe9:98d3:3805`
> Total slaves: **47** · channels: **144** · ambients: **26** · `ambients_rfir_slaves_rel`: **48** · `ambients_rfir_devices_rel`: **0**
> RFIR: `rfir_devices`: **0** · `rfir_remotes`: **0** · `rfir_commands`: **0** · `rfir_buttons`: **0**
> Capturado em **2026-11-30 21:01 UTC** por `dump-cadastro.py` (somente leitura).
> Dados: [`slaves.json`](slaves.json) · [`channels.json`](channels.json) · [`ambients.json`](ambients.json) · [`ambients_slaves_rel.json`](ambients_slaves_rel.json) · [`ambients_devices_rel.json`](ambients_devices_rel.json) · [`environment.json`](environment.json)
> Tipos de slave: `outlet` 45 · `three_phase_sensor` 2

## Environment

| chave esperada | estado |
|---|---|
| `CENTRAL_UUID` | ❌ ausente |
| `CENTRAL_ID` | ✅ `[146,156,126,91]` |
| `FREQUENCY` | ✅ `100` |
| `CENTRAL_API_KEY` | ❌ ausente |
| `CENTRAL_INITIAL_API_KEY` | ❌ ausente |

> Valores de chaves sensíveis mascarados na central (`<set len=N>`). `CENTRAL_API_KEY` preenchida = X-API-Key LIGADA nas rotas do myio-api-flows.

## Slaves

| id | addr_low | addr_high | type | name | ch | clamp | ambients | channels (nº · type · name) |
|---:|---:|---:|---|---|---:|---:|---|---|
| 1 | 1 | 248 | three_phase_sensor | 3F OAOBRAMAXARICANDUVAGW01L1L1Q101 | 1 | — | 13 L1_Q101 | 1 · three_phase_sensor · 3F OAOBRAMAXARICANDUVAGW01L1L1Q101 |
| 2 | 113 | 248 | outlet | `Iluminacão Externa ` ⚠ espaço | 2 | — | 14 QGBT-ADM | 0 · lamp · `Iluminação Ext.Frente Loja ` ⚠ espaço<br>0 · presence_sensor · `Ilum.Externa ` ⚠ espaço<br>1 · lamp · Ilumicanção Bandeira/Totem<br>1 · presence_sensor · Bandeira/Totem |
| 3 | 184 | 248 | outlet | `Ventilação CV 01/02 ` ⚠ espaço | 2 | — | 15 QE AC 01 ADM  (Ventiladores ADM) | 0 · lamp · CV-01<br>0 · presence_sensor · Chave CV-01<br>1 · lamp · CV-02<br>1 · presence_sensor · Chave-CV-02 |
| 4 | 174 | 248 | outlet | Ventilação CV-03 | 2 | — | 15 QE AC 01 ADM  (Ventiladores ADM), 38 Desligar Automação | 0 · lamp · CV-03<br>0 · presence_sensor · Chave CV-03<br>1 · plug · Desligar Automação |
| 5 | 214 | 248 | outlet | Exaustores 01/02 | 2 | — | 16 ` QE-EX01 ADM Exaustores ` ⚠ espaço | 0 · lamp · Exaustor EX-01<br>0 · presence_sensor · Chave EX-01<br>1 · lamp · Exaustor CE-01<br>1 · presence_sensor · Chave CE-01 |
| 6 | 244 | 248 | outlet | Exaustore QE EX01 (CV3) | 2 | — | 16 ` QE-EX01 ADM Exaustores ` ⚠ espaço | 0 · lamp · Exaustor CV-02<br>0 · presence_sensor · Chave Exaustor CV-02 |
| 7 | 126 | 249 | outlet | QE AC05 | 2 | — | 17 `QE AC05 manutenção ` ⚠ espaço | 0 · lamp · `Cv1 Sub Exaustor ` ⚠ espaço<br>0 · presence_sensor · `Chave Cv1 Sub Exaustor ` ⚠ espaço<br>1 · lamp · `CV2 Sub Exaustor ` ⚠ espaço<br>1 · presence_sensor · `Chave Cv2 Sub Exaustor ` ⚠ espaço |
| 8 | 202 | 248 | outlet | Exaustores Manutenção | 2 | — | 18 ` Manutenção QE-EX03` ⚠ espaço | 0 · lamp · ` SuBestação EX-01` ⚠ espaço<br>0 · presence_sensor · Chave EX-01<br>1 · lamp · SuBestação 02 EX02<br>1 · presence_sensor · Chave-EX02 |
| 9 | 190 | 248 | outlet | Exaustor EX-03 | 2 | — | 18 ` Manutenção QE-EX03` ⚠ espaço | 0 · lamp · Sala Baterias EX-03<br>0 · presence_sensor · Chave-EX-03 |
| 10 | 64 | 248 | outlet | Exaustor Retira Fácil | 2 | — | 19 Retira Facil QE EX-02 | 0 · lamp · `Exautor Retira ` ⚠ espaço<br>0 · presence_sensor · `Chave-Retira ` ⚠ espaço |
| 11 | 185 | 248 | outlet | `Barramentos A/B ` ⚠ espaço | 2 | — | 20 `QT Loja Iluminação ` ⚠ espaço | 0 · lamp · `Barr.A Marcenaria/Ferramentas/Cerâmicas ` ⚠ espaço<br>0 · presence_sensor · Chave- Barr-A<br>1 · lamp · Barr.B Marcenaria/Ceramicas/Pinturas<br>1 · presence_sensor · Chave Barr-B |
| 12 | 89 | 249 | outlet | Barramentos C/D | 2 | — | 20 `QT Loja Iluminação ` ⚠ espaço | 0 · lamp · Barra.C Ceramicas/Marcenaria/Pintura<br>0 · presence_sensor · Chave Baar-C<br>1 · lamp · Barr.D Marcenaria/Ceramicas/Ferramentas<br>1 · presence_sensor · Chave Barr-D |
| 13 | 186 | 248 | outlet | Barramentos E/F | 2 | — | 20 `QT Loja Iluminação ` ⚠ espaço | 0 · presence_sensor · Chave Barr-E<br>0 · lamp · Barr. E Banho/Cozinha/Eletrica<br>1 · lamp · Barr.F Banho/Cozinha<br>1 · presence_sensor · Chave Barr-F |
| 14 | 50 | 249 | outlet | Temperatura Frente (Corredor 04) | 2 | — | 21 `Temperaturas ` ⚠ espaço | 0 · lamp · Check Temp |
| 15 | 22 | 249 | outlet | `Depósito Térreo ` ⚠ espaço | 2 | — | 22 `QT Depósito Térreo ` ⚠ espaço | 0 · lamp · Barramento-A.3/A.4<br>0 · presence_sensor · Auto Barramento-A.3/A.4<br>1 · lamp · Barramento-A.1/A.2<br>1 · presence_sensor · Auto Barramento-A.1/A.2 |
| 16 | 224 | 248 | outlet | Temperatura Meio Loja Corredor 18 | 2 | — | 21 `Temperaturas ` ⚠ espaço | 0 · lamp · Check Temp.Meio |
| 17 | 115 | 248 | outlet | Temperatura Fundo Loja (Corredor 34) | 2 | — | 21 `Temperaturas ` ⚠ espaço | 0 · lamp · `Check Fundo ` ⚠ espaço |
| 18 | 67 | 248 | outlet | Drive (Entrada De Material No Estoque) | 2 | — | 23 Drive  (Entrada De Material No Estoque) | 0 · lamp · `Drive 1 ` ⚠ espaço<br>0 · presence_sensor · `Auto Drive 1 ` ⚠ espaço<br>1 · lamp · `Drive 2 ` ⚠ espaço<br>1 · presence_sensor · Auto Drive 2 |
| 19 | 2 | 248 | outlet | Drive 2 (Entrada De Material No Estoque | 2 | — | 23 Drive  (Entrada De Material No Estoque) | 0 · lamp · Drive 3<br>0 · presence_sensor · Auto Drive 3 |
| 20 | 80 | 249 | three_phase_sensor | Medidor Adm (Multimedidorgeral) ×160 X160A | 3 | — | 14 QGBT-ADM | — |
| 21 | 169 | 249 | outlet | Qt Deposito Subsolo 3 | 2 | — | 24 `Qt Desposito Subsolo ` ⚠ espaço | 0 · lamp · `Separação ` ⚠ espaço<br>0 · presence_sensor · `Auto Separação ` ⚠ espaço<br>1 · lamp · Recebimento<br>1 · presence_sensor · `Auto Recebimento ` ⚠ espaço |
| 22 | 230 | 249 | outlet | Qt Deposito SUBSOLO 1 | 2 | — | 24 `Qt Desposito Subsolo ` ⚠ espaço | 0 · lamp · Externa<br>0 · presence_sensor · `Auto Externa ` ⚠ espaço |
| 23 | 52 | 248 | outlet | Qt Depósito SUBSOLO 2 | 2 | — | 24 `Qt Desposito Subsolo ` ⚠ espaço | 0 · lamp · Ilum. Retirada/transp.1/2<br>0 · presence_sensor · Auto Ilum. Retirada/transp.1/2<br>1 · lamp · Ilum. Alta Dep.<br>1 · presence_sensor · Auto Ilum. Alta Dep. |
| 24 | 45 | 249 | outlet | Test 24 | 2 | — | 25 Test | 0 · lamp · 1<br>0 · presence_sensor · 1<br>1 · lamp · 2<br>1 · presence_sensor · 2 |
| 25 | 92 | 248 | outlet | `Termostato2 Ventilador ` ⚠ espaço | 2 | — | 26 Termostato 2 | 0 · lamp · V2<br>0 · presence_sensor · Auto V2<br>1 · presence_sensor · `Manual/ Automático ` ⚠ espaço |
| 26 | 47 | 249 | outlet | `Termostato 2 Compressor ` ⚠ espaço | 2 | — | 26 Termostato 2 | 0 · lamp · C2.1<br>0 · presence_sensor · Auto C2.1<br>1 · lamp · C2.2<br>1 · presence_sensor · Auto C2.2 |
| 27 | 247 | 248 | outlet | `Termostato 1 Ventilador ` ⚠ espaço | 2 | — | 27 Termostato 1 | 0 · lamp · V1<br>0 · presence_sensor · Auto V1<br>1 · presence_sensor · `Manual/automático ` ⚠ espaço |
| 28 | 62 | 248 | outlet | `Termostato 1 Compressor ` ⚠ espaço | 2 | — | 27 Termostato 1 | 0 · lamp · C1.1<br>0 · presence_sensor · Auto C1.1<br>1 · lamp · C1.2<br>1 · presence_sensor · Auto C1.2 |
| 29 | 37 | 248 | outlet | `Termostato 4 Ventilador ` ⚠ espaço | 2 | — | 28 Termostato 4 | 0 · lamp · V4<br>0 · presence_sensor · Auto V4<br>1 · presence_sensor · `Manual/ Automático ` ⚠ espaço |
| 30 | 249 | 248 | outlet | `Termostato 4 Compressor ` ⚠ espaço | 2 | — | 28 Termostato 4 | 0 · lamp · C4.1<br>0 · presence_sensor · Auto C4.1<br>1 · lamp · C4.2<br>1 · presence_sensor · Auto C4.2 |
| 31 | 195 | 248 | outlet | `Termostato 3 Ventilador ` ⚠ espaço | 2 | — | 29 Termostato 3 | 0 · lamp · V3<br>0 · presence_sensor · Auto V3<br>1 · presence_sensor · `Manual/ Automático ` ⚠ espaço |
| 32 | 161 | 248 | outlet | `Termostato 3 Compressor ` ⚠ espaço | 2 | — | 29 Termostato 3 | 0 · lamp · C3.1<br>0 · presence_sensor · Auto C3.1<br>1 · lamp · C3.2<br>1 · presence_sensor · Auto C3.2 |
| 33 | 105 | 248 | outlet | `Termostato 5 Ventilador ` ⚠ espaço | 2 | — | 30 Termostato 5 | 0 · lamp · V5<br>0 · presence_sensor · Auto V5<br>1 · presence_sensor · `Manual/ Automático ` ⚠ espaço |
| 34 | 119 | 248 | outlet | `Termostato 5 Compressor ` ⚠ espaço | 2 | — | 30 Termostato 5 | 0 · lamp · C5.1<br>0 · presence_sensor · Auto C5.1<br>1 · lamp · C5.2<br>1 · presence_sensor · Auto C5.2 |
| 35 | 162 | 248 | outlet | `Termostato 6 Ventilador ` ⚠ espaço | 2 | — | 31 Termostato 6 | 0 · lamp · V6<br>0 · presence_sensor · Auto V6<br>1 · presence_sensor · `Manual/ Automático ` ⚠ espaço |
| 36 | 244 | 249 | outlet | `Termostato 6 Compressor ` ⚠ espaço | 2 | — | 31 Termostato 6 | 0 · lamp · C6.1<br>0 · presence_sensor · Auto C6.1<br>1 · presence_sensor · Auto C6.2<br>1 · lamp · C6.2 |
| 37 | 50 | 248 | outlet | `Termostato 7 Ventilador ` ⚠ espaço | 2 | — | 32 Termostato 7 | 0 · lamp · V7<br>0 · presence_sensor · Auto V7<br>1 · presence_sensor · `Manual/automático ` ⚠ espaço |
| 38 | 225 | 249 | outlet | `Termostato 7 Compressor ` ⚠ espaço | 2 | — | 32 Termostato 7 | 0 · lamp · C7.1<br>0 · presence_sensor · Auto C7.1<br>1 · lamp · C7.2<br>1 · presence_sensor · Auto C7.2 |
| 39 | 83 | 249 | outlet | `Termostato 8 Ventilador ` ⚠ espaço | 2 | — | 33 Termostato 8 | 0 · lamp · V8<br>0 · presence_sensor · Auto V8<br>1 · presence_sensor · `Manual/automático ` ⚠ espaço |
| 40 | 73 | 249 | outlet | `Termostato 8 Compressor ` ⚠ espaço | 2 | — | 33 Termostato 8 | 0 · lamp · C8.1<br>0 · presence_sensor · Auto C8.1<br>1 · lamp · C8.2<br>1 · presence_sensor · Auto C8.2 |
| 41 | 68 | 249 | outlet | `Termostato 10 Ventilador ` ⚠ espaço | 2 | — | 34 Termostato 10 | 0 · lamp · V10<br>0 · presence_sensor · Auto V10<br>1 · presence_sensor · `Manual/automático ` ⚠ espaço |
| 42 | 149 | 248 | outlet | `Termostato 10 Compressor ` ⚠ espaço | 2 | — | 34 Termostato 10 | 0 · lamp · C10.1<br>0 · presence_sensor · Auto C10.1<br>1 · lamp · C10.2<br>1 · presence_sensor · Auto C10.2 |
| 43 | 175 | 248 | outlet | `Termostato 9 Ventilador ` ⚠ espaço | 2 | — | 35 Termostato 9 | 0 · lamp · V9<br>0 · presence_sensor · Auto V9<br>1 · presence_sensor · `Manual/automático ` ⚠ espaço |
| 44 | 141 | 248 | outlet | Termostato 9 | 2 | — | 35 Termostato 9 | 0 · lamp · C9.1<br>0 · presence_sensor · Auto C9.1<br>1 · lamp · C9.2<br>1 · presence_sensor · Auto C9.2 |
| 45 | 173 | 249 | outlet | `Gerador Diesel ` ⚠ espaço | 2 | — | 36 Gerador | 0 · presence_sensor · `Erreo Geral ` ⚠ espaço<br>1 · presence_sensor · Gerador Ligado |
| 46 | 58 | 248 | outlet | Gerador - Entrada De Rede | 2 | — | 36 Gerador | 0 · presence_sensor · Rede |
| 47 | 8 | 248 | outlet | Hidr. Entrada geral | 2 | — | 37 `Hidrometro ` ⚠ espaço | 0 · presence_sensor · Fonte<br>1 · flow_sensor · L |

## Ambients

| id | name | slaves |
|---:|---|---|
| 13 | L1_Q101 | 1 |
| 14 | QGBT-ADM | 2, 20 |
| 15 | QE AC 01 ADM  (Ventiladores ADM) | 3, 4 |
| 16 | ` QE-EX01 ADM Exaustores ` ⚠ espaço | 5, 6 |
| 17 | `QE AC05 manutenção ` ⚠ espaço | 7 |
| 18 | ` Manutenção QE-EX03` ⚠ espaço | 8, 9 |
| 19 | Retira Facil QE EX-02 | 10 |
| 20 | `QT Loja Iluminação ` ⚠ espaço | 11, 12, 13 |
| 21 | `Temperaturas ` ⚠ espaço | 14, 16, 17 |
| 22 | `QT Depósito Térreo ` ⚠ espaço | 15 |
| 23 | Drive  (Entrada De Material No Estoque) | 18, 19 |
| 24 | `Qt Desposito Subsolo ` ⚠ espaço | 21, 22, 23 |
| 25 | Test | 24 |
| 26 | Termostato 2 | 25, 26 |
| 27 | Termostato 1 | 27, 28 |
| 28 | Termostato 4 | 29, 30 |
| 29 | Termostato 3 | 31, 32 |
| 30 | Termostato 5 | 33, 34 |
| 31 | Termostato 6 | 35, 36 |
| 32 | Termostato 7 | 37, 38 |
| 33 | Termostato 8 | 39, 40 |
| 34 | Termostato 10 | 41, 42 |
| 35 | Termostato 9 | 43, 44 |
| 36 | Gerador | 45, 46 |
| 37 | `Hidrometro ` ⚠ espaço | 47 |
| 38 | Desligar Automação | 4 |
