# Campinas Subestação Principal: slaves sem device no ThingsBoard

> Gerado em 2026-12-02 (somente leitura). Fontes: `slaves.json` e `channels.json` (dump de 2026-12-01 12:35 UTC), devices do customer Campinas Shopping no TB e o de/para `data-ingestion-prod.git/logs/campinas/presetup-campinas-principal_de-para_RASCUNHO.csv`.

**97 slaves** existem na central `c248c77f…` (criados em 2026-11-30 23:27 UTC) e no GCDR/Ingestion, mas **não têm device no TB** com `centralId` da central nova e `slaveId` correspondente. Destes, 95 não existem no TB com nenhum nome.

| Origem | Qtd |
|---|---:|
| Hidrometros G0 (Data API) | 59 |
| Hidrometros G1/G2 | 16 |
| G1/G2 | 13 |
| G0 Nova | 9 |

| slave | addr | tipo | nome na central | canais | label | origem (central / slave / nome) |
|---:|---|---|---|---|---|---|
| 99 | 99/248 | outlet | `HIDR. SCP00480` | 0:presence_sensor, 1:flow_sensor | Outback | G0 Nova / 133 / Hidr. Outback x1 0m3 |
| 101 | 101/248 | outlet | `SCD SCP_INFERIOR_A 132 216 x1.9` | 0:presence_sensor | Inferior(A) | G0 Nova / 135 / SCD Inferior(A) 132 216 x1.9 |
| 102 | 102/248 | outlet | `SCD SCP_INFERIOR_D 132 414 x3.9` | 0:presence_sensor | Inferior(D) | G0 Nova / 136 / SCD Inferior(D) 132 414 x3.9 |
| 103 | 103/248 | outlet | `SCD SCP_SUPERIOR_E 132 720 x3.9` | 0:presence_sensor | Superior(E) | G0 Nova / 137 / SCD Superior(E) 132 720 x3.9 |
| 106 | 106/248 | infrared | `RM SCP_REPETIDOR_NIVEIS` | 1:infrared | Repetidor Niveis | G0 Nova / 141 / Repetidor Niveis |
| 107 | 107/248 | outlet | `SCD SCP_NIVEL_TERRACO 132 168 x1.95` | 0:presence_sensor | Nível Terraço | G0 Nova / 142 / SCD Nível_Terraço 132 168 x1.95 |
| 114 | 114/248 | outlet | `SW SCP_REPETIDOR_1` | 0:presence_sensor, 1:flow_sensor | SW Reborne | G0 Nova / 154 / SW Reborne |
| 116 | 116/248 | outlet | `HIDR. SCPAGU_SANASA x100` | 0:presence_sensor, 1:flow_sensor | Entrada Sanasa | G0 Nova / 156 / Entrada Sanasa |
| 120 | 120/248 | outlet | `HIDR. SCP00023 x100` | 0:presence_sensor, 1:flow_sensor | SI SENNOR | G0 Nova / 160 / Hidr.SI SENNOR |
| 158 | 158/248 | outlet | `HIDR. SCP00259` | 0:presence_sensor, 1:flow_sensor | SCP00259 | G1/G2 / 76 / HIDR. SCP00259 x1 0m3 |
| 159 | 159/248 | outlet | `HIDR. SCP0262A` | 0:presence_sensor, 1:flow_sensor | OMO | G1/G2 / 79 / Hidr. OMO x1 0m3 |
| 160 | 160/248 | outlet | `HIDR. SCP0215A` | 0:presence_sensor, 1:flow_sensor | Localiza | G1/G2 / 80 / Hidr. Localiza x1 0m3 |
| 162 | 162/248 | outlet | `HIDR. SCP0Q034` | 0:presence_sensor, 1:flow_sensor | Aquazero | G1/G2 / 82 / Hidr. Aquazero x1 0m3 |
| 163 | 163/248 | outlet | `HIDR. SCP00240` | 0:presence_sensor, 1:flow_sensor | Bono Pneu | G1/G2 / 83 / Hidr. Bono_Pneu x1 0m3 |
| 164 | 164/248 | outlet | `HIDR. SCP00501 x10` | 0:presence_sensor, 1:flow_sensor | Poupa Tempo | G1/G2 / 84 / Hidr. Poupa_Tempo x10 0m3 |
| 165 | 165/248 | outlet | `HIDR. SCP_PADOCA` | 0:presence_sensor, 1:flow_sensor | Padoca | G1/G2 / 85 / Hidr. Padoca x1 0m3 |
| 168 | 168/248 | outlet | `HIDR. SCP00204` | 0:presence_sensor, 1:flow_sensor | Drogaria Sao Paulo | G1/G2 / 90 / Hidr. Drogaria_Sao_Paulo x1 0m3 |
| 170 | 170/248 | outlet | `HIDR. SCP_DEPOSITO_DOCE_MIMO` | 0:presence_sensor, 1:flow_sensor | Depósito Doce Mimo | G1/G2 / 92 / Hidr. Depósito Doce Mimo x1 |
| 175 | 175/248 | outlet | `HIDR. SCP0Q031_1` | 0:presence_sensor, 1:flow_sensor | SCP0Q031 | G1/G2 / 97 / HIDR. SCP0Q031 x1 0m3 |
| 177 | 177/248 | three_phase_sensor | `3F SCP0Q271` | — | SCP0Q271 | G1/G2 / 99 / 3F SCP0Q271 |
| 178 | 178/248 | outlet | `HIDR. SCP_MC_DONALDS_G1_HID` | 0:presence_sensor, 1:flow_sensor | Mc Donalds G1 Hid | G1/G2 / 100 / Mc Donalds G1 Hid |
| 179 | 179/248 | outlet | `HIDR. SCP0T255C` | 0:presence_sensor, 1:flow_sensor | SCP0T255C | G1/G2 / 101 / HIDR. SCP0T255C x1 0m3 |
| 182 | 182/248 | outlet | `HIDR. SCP0Q010` | 0:presence_sensor, 1:flow_sensor | Cervejaria | Hidrometros G1/G2 / 1 / Hidr. Cervejaria x1 00001m3 |
| 184 | 184/248 | outlet | `HIDR. SCP00227` | 0:presence_sensor, 1:flow_sensor | Barbearia | Hidrometros G1/G2 / 3 / Hidr. Barbearia x1 0m3 |
| 185 | 185/248 | outlet | `HIDR. SCP0255A` | 0:presence_sensor, 1:flow_sensor | Pizza Hut | Hidrometros G1/G2 / 4 / Hidr. Pizza_Hut x1 0m3 |
| 186 | 186/248 | outlet | `HIDR. SCP0Q243_1` | 0:presence_sensor, 1:flow_sensor | Kopenhagen | Hidrometros G1/G2 / 5 / Hidr. Kopenhagen x1 0m3 |
| 187 | 187/248 | outlet | `HIDR. SCP0256A` | 0:presence_sensor, 1:flow_sensor | Dez Pasteis | Hidrometros G1/G2 / 6 / Hidr. Dez_Pasteis x1 0m3 |
| 189 | 189/248 | outlet | `HIDR. SCP00256` | 0:presence_sensor, 1:flow_sensor | Subway | Hidrometros G1/G2 / 9 / Hidr. Subway x1 0m3 |
| 190 | 190/248 | outlet | `HIDR. SCP0261B x10` | 0:presence_sensor, 1:flow_sensor | Popeyes | Hidrometros G1/G2 / 10 / Hidr. Popeyes x10 0m3 |
| 191 | 191/248 | outlet | `HIDR. SCP00228` | 0:presence_sensor, 1:flow_sensor | Brasil Cacau | Hidrometros G1/G2 / 11 / Hidr. Brasil_Cacau x1 0m3 |
| 192 | 192/248 | outlet | `HIDR. SCP0261A x10` | 0:presence_sensor, 1:flow_sensor | Burguer king | Hidrometros G1/G2 / 12 / Hidr. Burguer_king x10 0m3 |
| 193 | 193/248 | outlet | `HIDR. SCP00230 x10` | 0:presence_sensor, 1:flow_sensor | Vivendas camarao | Hidrometros G1/G2 / 13 / Hidr. Vivendas_camarao x10 0m3 |
| 194 | 194/248 | outlet | `HIDR. SCP00258` | 0:presence_sensor, 1:flow_sensor | Suco Bagaco | Hidrometros G1/G2 / 14 / Hidr. Suco_Bagaco x1 0m3 |
| 195 | 195/248 | outlet | `HIDR. SCP00225` | 0:presence_sensor, 1:flow_sensor | Qoculos | Hidrometros G1/G2 / 15 / Hidr. Qoculos x1 0m3 |
| 196 | 196/248 | outlet | `HIDR. SCP00217` | 0:presence_sensor, 1:flow_sensor | Rei Do Mate | Hidrometros G1/G2 / 17 / Hidr. Rei_Do_Mate X1 0m3 |
| 197 | 197/248 | outlet | `HIDR. SCP00215` | 0:presence_sensor, 1:flow_sensor | Antony | Hidrometros G1/G2 / 18 / Hidr. Antony x1 0 m3 |
| 198 | 198/248 | outlet | `HIDR. SCP0Q117` | 0:presence_sensor, 1:flow_sensor | McDonald's G1 | Hidrometros G1/G2 / 19 / Hidr. McDonald's_G1 x1 0m3 |
| 200 | 200/248 | outlet | `HIDR. SCP00229` | 0:presence_sensor, 1:flow_sensor | Kobi | Hidrometros G1/G2 / 22 / Hidr. Kobi x1 0m3 |
| 202 | 202/248 | outlet | `HIDR. SCP00432 x10` | 0:presence_sensor, 1:flow_sensor | Riachuelo | Hidrometros G0 (Data API) / 1 / Hidr. Riachuelo x10 0m3 |
| 203 | 203/248 | outlet | `HIDR. SCP00307 x100` | 0:presence_sensor, 1:flow_sensor | McDonald's | Hidrometros G0 (Data API) / 2 / Hidr. McDonald's x100 0m3 |
| 204 | 204/248 | outlet | `HIDR. SCP00250 x100` | 0:presence_sensor, 1:flow_sensor | Cinépolis | Hidrometros G0 (Data API) / 3 / Hidr. Cinépolis x100 0m3 |
| 205 | 205/248 | outlet | `HIDR. SCPAGU_ADM x10` | 0:presence_sensor, 1:flow_sensor | ADM | Hidrometros G0 (Data API) / 4 / Hidr. ADM x10 0m3 |
| 206 | 206/248 | outlet | `HIDR. SCP00605` | 0:presence_sensor, 1:flow_sensor | Detran | Hidrometros G0 (Data API) / 5 / Hidr. Detran x1 0m3 |
| 207 | 207/248 | outlet | `HIDR. SCP00604 x10` | 0:presence_sensor, 1:flow_sensor | Consultare | Hidrometros G0 (Data API) / 6 / Hidr. Consultare x10 0m3 |
| 208 | 208/248 | outlet | `HIDR. SCP00602` | 0:presence_sensor, 1:flow_sensor | Centauro | Hidrometros G0 (Data API) / 7 / Hidr. Centauro x1 0m3 |
| 209 | 209/248 | outlet | `HIDR. SCP_CHUTE_AO_GOL` | 0:presence_sensor, 1:flow_sensor | Chute ao gol | Hidrometros G0 (Data API) / 8 / Hidr. Chute_ao_gol x1 0m3 |
| 211 | 211/248 | outlet | `HIDR. SCP00601 x10` | 0:presence_sensor, 1:flow_sensor | Americanas | Hidrometros G0 (Data API) / 10 / Hidr. Americanas x10 0m3 |
| 213 | 213/248 | outlet | `HIDR. SCP0124A x10` | 0:presence_sensor, 1:flow_sensor | Cacau cafe | Hidrometros G0 (Data API) / 12 / Hidr. Cacau_cafe x10 0m3 |
| 214 | 214/248 | outlet | `HIDR. SCP00603` | 0:presence_sensor, 1:flow_sensor | C&A | Hidrometros G0 (Data API) / 13 / Hidr. C&A x1 0m3 |
| 215 | 215/248 | outlet | `HIDR. SCP00303` | 0:presence_sensor, 1:flow_sensor | KFC | Hidrometros G0 (Data API) / 14 / Hidr. KFC x1 0m3 |
| 216 | 216/248 | outlet | `HIDR. SCP00317 x10` | 0:presence_sensor, 1:flow_sensor | Parmeggio | Hidrometros G0 (Data API) / 15 / Hidr. Parmeggio x10 0m3 |
| 218 | 218/248 | outlet | `HIDR. SCP00315` | 0:presence_sensor, 1:flow_sensor | Bobs | Hidrometros G0 (Data API) / 17 / Hidr. Bobs x1 0m3 |
| 219 | 219/248 | outlet | `HIDR. SCP00405` | 0:presence_sensor, 1:flow_sensor | Makibela | Hidrometros G0 (Data API) / 18 / Hidr. Makibela x1 0m3 |
| 221 | 221/248 | outlet | `HIDR. SCP00409` | 0:presence_sensor, 1:flow_sensor | Morana | Hidrometros G0 (Data API) / 20 / Hidr. Morana x1 0m3 |
| 222 | 222/248 | outlet | `HIDR. SCP00407` | 0:presence_sensor, 1:flow_sensor | Drogasil | Hidrometros G0 (Data API) / 21 / Hidr. Drogasil x1 0m3 |
| 224 | 224/248 | outlet | `HIDR. SCP00411` | 0:presence_sensor, 1:flow_sensor | Ferracine | Hidrometros G0 (Data API) / 23 / Hidr. Ferracine x1 0m3 |
| 226 | 226/248 | outlet | `HIDR. SCP0401B` | 0:presence_sensor, 1:flow_sensor | GBK Burguer | Hidrometros G0 (Data API) / 25 / Hidr. GBK_Burguer x1 0m3 |
| 227 | 227/248 | outlet | `HIDR. SCP0412A` | 0:presence_sensor, 1:flow_sensor | Usa Flex | Hidrometros G0 (Data API) / 26 / Hidr. Usa_Flex x1 0m3 |
| 228 | 228/248 | outlet | `HIDR. SCP00426` | 0:presence_sensor, 1:flow_sensor | Hope | Hidrometros G0 (Data API) / 27 / Hidr. Hope x1 0m3 |
| 230 | 230/248 | outlet | `HIDR. SCP00055` | 0:presence_sensor, 1:flow_sensor | Pernambucanas | Hidrometros G0 (Data API) / 29 / Hidr. Pernambucanas x1 0m3 |
| 232 | 232/248 | outlet | `HIDR. SCP0412B` | 0:presence_sensor, 1:flow_sensor | Natura | Hidrometros G0 (Data API) / 32 / Hidr. Natura x1 0m3 |
| 233 | 233/248 | outlet | `HIDR. SCP00252` | 0:presence_sensor, 1:flow_sensor | Marabraz | Hidrometros G0 (Data API) / 33 / Hidr. Marabraz x1 0m3 |
| 234 | 234/248 | outlet | `HIDR. SCP00253 x10` | 0:presence_sensor, 1:flow_sensor | Di gaspi | Hidrometros G0 (Data API) / 34 / Hidr. Di_gaspi x10 0m3 |
| 235 | 235/248 | outlet | `HIDR. SCP0124B` | 0:presence_sensor, 1:flow_sensor | Face Doctor | Hidrometros G0 (Data API) / 36 / Hidr. Face_Doctor x1 0m3 |
| 236 | 236/248 | outlet | `HIDR. SCP00068` | 0:presence_sensor, 1:flow_sensor | Achei na lojinha | Hidrometros G0 (Data API) / 37 / Hidr. Achei_na_lojinha x1 0m3 |
| 237 | 237/248 | outlet | `HIDR. SCP00431` | 0:presence_sensor, 1:flow_sensor | Casas Bahia | Hidrometros G0 (Data API) / 41 / Hidr. Casas_Bahia x1 0m3 |
| 238 | 238/248 | outlet | `HIDR. SCP00309` | 0:presence_sensor, 1:flow_sensor | Leitura | Hidrometros G0 (Data API) / 42 / Hidr. Leitura x1 0m3 |
| 239 | 239/248 | outlet | `HIDR. SCP_PATRONI` | 0:presence_sensor, 1:flow_sensor | Patroni | Hidrometros G0 (Data API) / 43 / Hidr. Patroni x1 0m3 |
| 241 | 241/248 | outlet | `HIDR. SCP0D010` | 0:presence_sensor, 1:flow_sensor | Grileto | Hidrometros G0 (Data API) / 45 / Hidr. Grileto x1 0m3 |
| 242 | 242/248 | outlet | `HIDR. SCP_GRILETO` | 0:presence_sensor, 1:flow_sensor | Grileto | Hidrometros G0 (Data API) / 46 / Hidr. Grileto x1 0m3 |
| 243 | 243/248 | outlet | `HIDR. SCP00305` | 0:presence_sensor, 1:flow_sensor | Sucao | Hidrometros G0 (Data API) / 47 / Hidr. Sucao x1 0m3 |
| 244 | 244/248 | outlet | `HIDR. SCP00302` | 0:presence_sensor, 1:flow_sensor | Divino Fogão | Hidrometros G0 (Data API) / 48 / Hidr. Divino Fogão x1 0m3 |
| 246 | 246/248 | outlet | `HIDR. SCP0412C` | 0:presence_sensor, 1:flow_sensor | Boreli | Hidrometros G0 (Data API) / 51 / Hidr. Boreli x1 0m3 |
| 247 | 247/248 | outlet | `HIDR. SCP0401A` | 0:presence_sensor, 1:flow_sensor | Colonial | Hidrometros G0 (Data API) / 52 / Hidr. Colonial x1 0m3 |
| 248 | 248/248 | outlet | `HIDR. SCP00313` | 0:presence_sensor, 1:flow_sensor | Panqueca | Hidrometros G0 (Data API) / 53 / Hidr. Panqueca x1 0m3 |
| 249 | 249/248 | outlet | `HIDR. SCP00311` | 0:presence_sensor, 1:flow_sensor | Fogao Mineiro | Hidrometros G0 (Data API) / 54 / Hidr. Fogao_Mineiro x1 0m3 |
| 251 | 251/248 | outlet | `HIDR. SCP00312` | 0:presence_sensor, 1:flow_sensor | Galico | Hidrometros G0 (Data API) / 55 / Hidr. Galico x1 0m3 |
| 252 | 252/248 | outlet | `HIDR. SCP0Q0261` | 0:presence_sensor, 1:flow_sensor | Ja acai | Hidrometros G0 (Data API) / 56 / Hidr. Ja_acai x1 0m3 |
| 253 | 253/248 | outlet | `HIDR. SCP0Q243_2` | 0:presence_sensor, 1:flow_sensor | Kopenhagen | Hidrometros G0 (Data API) / 57 / Hidr. Kopenhagen x1 0m3 |
| 254 | 1/249 | outlet | `HIDR. SCP0Q007 x10` | 0:presence_sensor, 1:flow_sensor | McDonald P7 G0 | Hidrometros G0 (Data API) / 58 / Hidr. McDonald_P7_G0 x10 0m3 |
| 255 | 2/249 | outlet | `HIDR. SCP_BAKED_POTATO` | 0:presence_sensor, 1:flow_sensor | Baked Potato | Hidrometros G0 (Data API) / 59 / Hidr. Baked_Potato x1 0m3 |
| 256 | 3/249 | outlet | `HIDR. SCP00314` | 0:presence_sensor, 1:flow_sensor | Matuto | Hidrometros G0 (Data API) / 60 / Hidr. Matuto x1 0m3 |
| 257 | 4/249 | outlet | `TEMP. SCP_PONTO_02` | — | Temperatura G1 (Ponto 02) | Hidrometros G0 (Data API) / 62 / Temperatura G1 (Ponto 02) |
| 258 | 5/249 | outlet | `TEMP. SCP_PONTO_01` | — | Temperatura G2( Ponto 1) | Hidrometros G0 (Data API) / 64 / Temperatura G2( Ponto 1) |
| 261 | 8/249 | outlet | `TEMP. SCP_PONTO_04` | — | Temperatura Alimentação G0( Ponto 04) | Hidrometros G0 (Data API) / 67 / Temperatura Alimentação G0( Ponto 04) |
| 262 | 9/249 | outlet | `TEMP. SCP_PONTO_06` | — | Temperatura G0( Ponto 06) | Hidrometros G0 (Data API) / 68 / Temperatura G0( Ponto 06) |
| 264 | 11/249 | outlet | `TEMP. SCP_PONTO_07` | — | Temperatura C&A(Ponto 07) | Hidrometros G0 (Data API) / 70 / Temperatura C&A(Ponto 07) |
| 265 | 12/249 | outlet | `TEMP. SCP_PONTO_09` | — | Temperatua RiHappy(Ponto 9) | Hidrometros G0 (Data API) / 71 / Temperatua RiHappy(Ponto 9) |
| 266 | 13/249 | outlet | `TEMP. SCP_PONTO_08` | — | Temperatura Melissa ( Ponto 8) | Hidrometros G0 (Data API) / 72 / Temperatura Melissa ( Ponto 8) |
| 268 | 15/249 | outlet | `HIDR. SCP00300 x0.2` | 0:presence_sensor, 1:flow_sensor | Cia da crianca | Hidrometros G0 (Data API) / 75 / Hidr. Cia_da_crianca x0.2 0m3 |
| 269 | 16/249 | outlet | `HIDR. SCP_CREPFY_G1` | 0:presence_sensor, 1:flow_sensor | Crepfy g1 | Hidrometros G0 (Data API) / 76 / Hidr. Crepfy_g1 x1 0m3 |
| 271 | 18/249 | outlet | `HIDR. SCP0Q031_2` | 0:presence_sensor, 1:flow_sensor | BK Q G1 | Hidrometros G0 (Data API) / 78 / Hidr. BK_Q_G1 x1 0m3 |
| 273 | 20/249 | outlet | `HIDR. SCP00123` | 0:presence_sensor, 1:flow_sensor | HappyMachine | Hidrometros G0 (Data API) / 81 / Hidr. HappyMachine x1 0m3 |
| 274 | 21/249 | outlet | `HIDR. SCP00027` | 0:presence_sensor, 1:flow_sensor | Rihappy | Hidrometros G0 (Data API) / 84 / Hidr. Rihappy x1 |
| 276 | 23/249 | outlet | `HIDR. SCP_CACAU_SHOW` | 0:presence_sensor, 1:flow_sensor | Cacau Show | Hidrometros G0 (Data API) / 86 / Cacau Show |
| 277 | 24/249 | outlet | `SW SCP_REPETIDOR_4` | 0:presence_sensor, 1:flow_sensor | SW Reborne | Hidrometros G0 (Data API) / 87 / SW Reborne |
| 279 | 26/249 | outlet | `HIDR. SCP00013` | 0:presence_sensor, 1:flow_sensor | Coco Bambu | Hidrometros G0 (Data API) / 90 / Hidr. Coco Bambu |
