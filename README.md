<p align="center"><img src="docs/img/icon.png" width="84" alt=""></p>

<h1 align="center">FlowDesigner</h1>

<p align="center"><b>Diagrammi di flusso, processi e Gantt nel browser.</b><br>
Gratuito, nessuna installazione, nessun account.</p>

<p align="center"><a href="https://lucru-croc.github.io/FlowDesigner/"><b>▶ Apri FlowDesigner</b></a></p>

![FlowDesigner – ciclo di sviluppo software con modalità processo](docs/img/processo.png)

## Funzioni

- **115 forme**: diagramma di flusso, forme base, rete e IT (computer, stampanti, server, router, firewall, Wi-Fi…), UML, BPMN, ingegneria del software (ER, DFD, requisiti, user story), pianificazione e Gantt, processi aziendali (VSM, EPC, corsie).
- **Collegamenti** ad angolo, diritti o curvi, con etichette e frecce UML/ER (ereditarietà, composizione, cardinalità a zampa di gallina).
- **Modalità processo**: responsabile, stato, priorità, durata, avanzamento, costo e scadenza su ogni forma; riepilogo con tabella modificabile, **Gantt**, vista **Risorse** e **percorso critico (CPM)** con date previste e giorni lavorativi.
- **Creazione guidata**: scrivi o incolla da Excel l'elenco delle attività e scegli processo, roadmap Gantt o Kanban.
- **Modelli pronti**: flusso, ciclo di sviluppo, BPMN, casi d'uso, classi, ER, rete aziendale, DFD, roadmap, Kanban, VSM, interfunzionale.
- **Esportazione** in PDF (con riepilogo, Gantt e risorse allegati), PNG, SVG e CSV.
- Annulla/ripeti, copia/incolla, allineamento e distribuzione, recupero automatico del lavoro non salvato.

| Gantt e percorso critico | Creazione guidata |
|---|---|
| ![Gantt](docs/img/gantt.png) | ![Creazione guidata](docs/img/guidata.png) |
| **Roadmap** | **BPMN** |
| ![Roadmap](docs/img/roadmap.png) | ![BPMN](docs/img/bpmn.png) |

## Come funziona

FlowDesigner gira interamente nel browser (Chrome, Edge, Firefox, Safari) su computer Windows, Mac e Linux. Non c'è un server: i diagrammi non vengono inviati da nessuna parte.

- **Salva** scarica il progetto come file `.json` sul tuo computer; **Apri** lo ricarica (legge anche i vecchi file `.flow`).
- Il browser tiene anche una copia automatica dell'ultimo lavoro non salvato, ma non sostituisce il salvataggio: se cancelli i dati del browser va persa.
- Il PDF è creato nel browser come immagine ad alta risoluzione.

## Sviluppo

L'app è fatta di soli file HTML, CSS e JavaScript nella cartella [`docs/`](docs), pubblicata così com'è da GitHub Pages: nessuna dipendenza, nessuna compilazione.

```bash
npx serve docs                 # anteprima locale su http://localhost:3000
node scripts/build-web.js      # opzionale: tutta l'app in un unico file (dist/flowdesigner.html)
```

| File | Contenuto |
|---|---|
| `docs/index.html`, `docs/style.css` | Interfaccia |
| `docs/app.js` | Editor: disegno, selezione, collegamenti, annulla, pannello proprietà, esportazioni |
| `docs/shapes.js` | Definizione di tutte le forme |
| `docs/process.js` | Modalità processo: dati, CPM, riepilogo, Gantt, risorse, modelli |
| `docs/wizard.js` | Creazione guidata e disposizione automatica |
| `docs/web.js` | Salvataggio dei file e PDF nel browser |
| `docs/icons.js` | Icone |

## Licenza

[MIT](LICENSE): libero per uso personale e commerciale.
