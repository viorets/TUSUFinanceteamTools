// Chart from Excel: the first sheet of an Excel or CSV file (or an example budget) becomes a Plotly chart, downloaded
// as SVG. Colours follow the site's chart theme (js/themes.js), the chart font is kept in this browser, and the
// gradient fill comes from js/gradient.js. SheetJS loads when a file is opened and Plotly when the first chart is drawn
// (js/libs.js), so opening the site does not download them.
import { xlsx, plotly } from './libs.js';
import { gradientize } from './gradient.js';
import { forEditing } from './chart-svg.js';
import { actionMenu, fileOk, notOurs, openCard } from './view-tools.js';
import { pairHex } from './hex-color.js';
import { currentTheme, CHART_FONTS, fontStack } from './themes.js';

/** Starts the chart tool in `root` (the #svgTool view, whose markup is in index.html). */
export function openChart(root) {
    const $ = (id) => root.querySelector('#' + id);

    // Chart colours follow the site theme (applyTheme below); these are the default theme's.
    let themeColors = ["#1b4965", "#5fa8d3", "#62b6cb", "#bee9e8", "#cae9ff"];
    let treemapColors = ["#1b4965", "#3a7a9e", "#5fa8d3", "#62b6cb", "#8fcad6", "#bee9e8", "#cae9ff"];
    const themeBg = "#ffffff";
    let themeFg = "#1b4965";
    let themeFont = "'LINE Seed Sans TH', 'LINE Seed TH', sans-serif"; // set by the Chart font select

    let rawData = [];
    let filteredData = [];
    let columns = [];
    let filterState = {};
    let seriesNames = []; // the drawn chart's series, in drawing order

    const fileInput = $('fileInput');
    const chartTypeSelect = $('chartType');
    const xAxisSelect = $('xAxis');
    const yAxisSelect = $('yAxis');
    const yAxis2Select = $('yAxis2');
    const yAxis2Group = $('yAxis2Group');
    const colorGroup2 = $('colorGroup2');

    const val1ColorInput = $('val1Color');
    const val2ColorInput = $('val2Color');
    const presets1 = $('presets1');
    const presets2 = $('presets2');

    const labelPositionSelect = $('labelPosition');
    const dashXAxisCheckbox = $('dashXAxis');
    const gradientCheckbox = $('gradientFill');
    try { gradientCheckbox.checked = localStorage.getItem('chart-gradient') === '1'; } catch { /* storage off */ }
    gradientCheckbox.addEventListener('change', () => { try { localStorage.setItem('chart-gradient', gradientCheckbox.checked ? '1' : '0'); } catch { /* not kept */ } });
    const dynamicFiltersContainer = $('dynamicFilters');
    const exportSvgBtn = $('exportSvgBtn');
    const labelFontSizeInput = $('labelFontSize');
    const labelFontColorInput = $('labelFontColor');
    const legendFontSizeInput = $('legendFontSize');
    const legendFontColorInput = $('legendFontColor');
    const gd = $('chart');

    function createPresets(container, inputElement) {
        container.replaceChildren();
        themeColors.forEach(color => {
            const swatch = document.createElement('div');
            swatch.className = 'color-swatch';
            swatch.style.backgroundColor = color;
            swatch.addEventListener('click', () => {
                inputElement.value = color;
                inputElement.dispatchEvent(new Event('change')); // redraws the chart and updates the HEX field
            });
            container.appendChild(swatch);
        });
    }
    createPresets(presets1, val1ColorInput);
    createPresets(presets2, val2ColorInput);
    // A theme sets the preset swatches and the colour values: series 1 and 2, label and legend text.
    const setChartFont = (family) => { themeFont = family; if (rawData.length) updateChart(); };
    const applyTheme = (t) => {
        themeColors = t.presets || t.chart.slice(0, 5);
        treemapColors = t.chart.slice();
        themeFg = t.ink;
        createPresets(presets1, val1ColorInput);
        createPresets(presets2, val2ColorInput);
        [[val1ColorInput, t.chart[0]], [val2ColorInput, t.chart[1]], [labelFontColorInput, t.ink], [legendFontColorInput, t.ink]]
            .forEach(([el, c]) => { el.value = c; el.dispatchEvent(new Event('change')); });
    };

    fileInput.addEventListener('change', handleFileUpload);
    $('cxOpen').addEventListener('click', () => fileInput.click());

    const updateTriggers = [
        chartTypeSelect, xAxisSelect, yAxisSelect, yAxis2Select,
        val1ColorInput, val2ColorInput, labelPositionSelect,
        dashXAxisCheckbox, gradientCheckbox, labelFontSizeInput, labelFontColorInput,
        legendFontSizeInput, legendFontColorInput
    ];

    // Colour boxes redraw live while their colour is dragged (scrubbed), at most once a frame.
    let liveFrame = 0;
    [val1ColorInput, val2ColorInput, labelFontColorInput, legendFontColorInput].forEach(el => el.addEventListener('input', () => {
        cancelAnimationFrame(liveFrame); liveFrame = requestAnimationFrame(updateChart);
    }));
    updateTriggers.forEach(el => {
        el.addEventListener('change', () => {
            if (el === chartTypeSelect) {
                const type = chartTypeSelect.value;
                const showSecond = (type === 'combo' || type === 'area2');
                yAxis2Group.style.display = showSecond ? 'flex' : 'none';
                colorGroup2.style.display = showSecond ? 'flex' : 'none';
            }
            updateChart();
        });
    });

    // Download SVG: a menu of builds named by the app the file is for; the last choice is remembered and focused.
    const SVG_BUILDS = [['standard', 'Standard', 'For Word, PowerPoint and the web'],
        ['illustrator', 'For Illustrator', 'Each area is one shape: move a point and the fill and line move together'],
        ['canva', 'For Canva', 'Each series is a group: its fill, line and markers move together']];
    exportSvgBtn.addEventListener('click', () => {
        let last = null; try { last = localStorage.getItem('chart-svg-target'); } catch { /* storage off */ }
        actionMenu(exportSvgBtn, SVG_BUILDS, (v) => { try { localStorage.setItem('chart-svg-target', v); } catch { /* not kept */ } exportSVG(v); }, { focus: last });
    });

    // Status line above the chart; errors in red.
    const statusEl = $('chartStatus');
    const chartStatus = (t, err = false) => { statusEl.textContent = t; statusEl.classList.toggle('cx-error', err); };

    // Plotly (about 1 MB) loads the first time a chart is drawn; the status line says so meanwhile, then shows
    // what it said before.
    let Plotly = window.Plotly || null; let plotlyWait = null;
    function drawLib() {
        if (Plotly) return Promise.resolve(Plotly);
        if (!plotlyWait) {
            const prev = statusEl.textContent; const prevErr = statusEl.classList.contains('cx-error');
            chartStatus('Loading the chart drawing tool (first time only)…');
            plotlyWait = plotly().then((P) => { Plotly = P; chartStatus(prev, prevErr); return P; },
                (err) => { plotlyWait = null; chartStatus(err.message, true); throw err; });
        }
        return plotlyWait;
    }

    // Rows (one object per row, keyed by the first row's names) from a file or the example: fields, filters, chart.
    function loadRows(rows, label) {
        rows = rows.filter(r => Object.values(r).some(v => v !== '' && v != null));
        if (!rows.length) { chartStatus(`${label}: this sheet has no rows under its column names.`, true); return false; }
        rawData = rows; filteredData = [...rawData]; columns = Object.keys(rawData[0]);
        if (columns.length < 2) { chartStatus(`${label}: a chart needs at least two columns (names and values); this sheet has one.`, true); return false; }
        [xAxisSelect, yAxisSelect, yAxis2Select].forEach(s => { s.disabled = false; });
        $('chartEmpty').hidden = true; gd.hidden = false; exportSvgBtn.disabled = false;
        chartStatus(`${label} · ${rawData.length.toLocaleString()} rows, ${columns.length} columns`);
        $('cxFileName').textContent = label; $('cxOpen').textContent = 'Open another file…';
        populateDropdowns(); buildFilters(); updateChart();
        return true;
    }
    const ACCEPT = ['.xlsx', '.xls', '.csv']; const WHAT = 'Excel or CSV files (.xlsx, .xls, .csv)';
    function handleFileUpload(event) { const file = event.target.files[0]; event.target.value = ''; if (file) openFile(file); }
    // A workbook with several sheets: the sheet asked for (the Excel editor's open sheet), else the first sheet that has
    // rows under two or more column names. The Sheet list beside the file name switches sheets.
    const sheetPick = $('cxSheet'); let book = null; let bookName = ''; let XL = null;
    const rowsOf = (name) => XL.utils.sheet_to_json(book.Sheets[name]);
    const usable = (name) => { try { const r = rowsOf(name).filter((x) => Object.values(x).some((v) => v !== '' && v != null)); return r.length && Object.keys(r[0]).length > 1; } catch { return false; } };
    function showSheet(name) {
        sheetPick.value = name;
        loadRows(rowsOf(name), book.SheetNames.length > 1 ? `${bookName} · ${name}` : bookName);
    }
    sheetPick.addEventListener('change', () => { if (book) showSheet(sheetPick.value); });
    async function openFile(file, want = '') {
        if (!fileOk(file, ACCEPT)) { chartStatus(notOurs(file, WHAT), true); return; }
        chartStatus(`Opening ${file.name}…`);
        let XLSX, buf;
        try { XLSX = await xlsx(); } catch (err) { chartStatus(err.message, true); return; }
        try { buf = await file.arrayBuffer(); } catch { chartStatus(`${file.name} could not be read. Try saving it again, then open it once more.`, true); return; }
        try {
            const workbook = XLSX.read(new Uint8Array(buf), { type: 'array' });
            if (!workbook.SheetNames.length) throw new Error('no sheet');
            book = workbook; bookName = file.name; XL = XLSX;
            const names = workbook.SheetNames;
            sheetPick.replaceChildren(...names.map((n) => new Option(n, n))); sheetPick.hidden = names.length < 2;
            showSheet(names.includes(want) ? want : names.find(usable) || names[0]);
        } catch (err) {
            console.warn(err);
            chartStatus(`${file.name} is not an Excel or CSV file this tool can read. Open an .xlsx, .xls or .csv file.`, true);
        }
    }
    // First screen (js/view-tools.js openCard): open, drop or paste a file, or load an example budget to see how it works.
    const example = () => {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const budget = [120, 120, 135, 135, 140, 150, 150, 155, 160, 160, 170, 180];
        const actual = [112, 126, 129, 141, 138, 152, 147, 161, 158, 166, 171, 175];
        loadRows(months.map((m, i) => ({ Month: m, 'Budget (฿)': budget[i] * 1000, 'Actual (฿)': actual[i] * 1000, Quarter: `Q${Math.floor(i / 3) + 1}` })), 'Example: monthly budget and actual');
    };
    openCard($('chartEmpty'), {
        icon: '<svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-8"/></svg>',
        heading: 'h3', title: 'Make a chart from an Excel sheet',
        text: 'Pick a sheet with column names in the first row, such as months and amounts. The chart takes the team colours, and the SVG pastes sharp into Word, PowerPoint and Canva.',
        accept: ACCEPT, what: WHAT, buttonId: 'chartOpen',
        more: [{ id: 'chartExample', label: 'Try an example', run: example }],
        limit: '.xlsx, .xls or .csv · the file stays on this device', zone: root, onFiles: (fs) => openFile(fs[0]),
    });

    function populateDropdowns() {
        xAxisSelect.innerHTML = '';
        yAxisSelect.innerHTML = '';
        yAxis2Select.innerHTML = '';

        columns.forEach(col => {
            xAxisSelect.add(new Option(col, col));
            yAxisSelect.add(new Option(col, col));
            yAxis2Select.add(new Option(col, col));
        });

        if (columns.length > 1) yAxisSelect.selectedIndex = 1;
        if (columns.length > 2) yAxis2Select.selectedIndex = 2;
        else if (columns.length > 1) yAxis2Select.selectedIndex = 1;
    }

    function buildFilters() {
        dynamicFiltersContainer.innerHTML = '';
        filterState = {};

        columns.forEach(col => {
            let isCalculatable = true;
            for (let i = 0; i < Math.min(rawData.length, 50); i++) {
                let val = rawData[i][col];
                if (val !== undefined && val !== null && val !== '') {
                    if (isNaN(Number(val))) {
                        isCalculatable = false;
                        break;
                    }
                }
            }

            if (!isCalculatable) {
                const uniqueValues = [...new Set(rawData.map(item => item[col]))].filter(val => val !== undefined && val !== null);

                if (uniqueValues.length > 0 && uniqueValues.length < 100) {
                    // One column's values, folded away until opened; a long list gets a search box.
                    const group = document.createElement('details');
                    group.className = 'cx-filter';
                    const summary = document.createElement('summary');
                    const name = document.createElement('span'); name.textContent = col;
                    const count = document.createElement('small'); count.className = 'cx-fcount';
                    summary.append(name, count);
                    const setCount = () => { const k = (filterState[col] || []).length; count.textContent = k ? `${k} of ${uniqueValues.length} ticked` : `${uniqueValues.length} values`; };
                    setCount();
                    group.appendChild(summary);

                    const cbListContainer = document.createElement('div');
                    cbListContainer.className = 'cb-list-container';

                    if (uniqueValues.length > 8) {
                        const find = document.createElement('input');
                        find.type = 'search'; find.className = 'cx-fsearch'; find.placeholder = 'Find a value'; find.autocomplete = 'off';
                        find.setAttribute('aria-label', `Find a value in ${col}`);
                        find.addEventListener('input', () => {
                            const t = find.value.trim().toLowerCase();
                            cbListContainer.querySelectorAll('.cb-item').forEach((l) => { l.hidden = !!t && !l.textContent.toLowerCase().includes(t); });
                        });
                        group.appendChild(find);
                    }

                    uniqueValues.forEach(val => {
                        const cbLabel = document.createElement('label');
                        cbLabel.className = 'cb-item';

                        const cb = document.createElement('input');
                        cb.type = 'checkbox';
                        cb.value = val;

                        cb.addEventListener('change', () => {
                            const checkedBoxes = Array.from(cbListContainer.querySelectorAll('input:checked')).map(el => el.value);
                            filterState[col] = checkedBoxes;
                            setCount();
                            applyFilters();
                        });

                        cbLabel.appendChild(cb);
                        cbLabel.appendChild(document.createTextNode(val));
                        cbListContainer.appendChild(cbLabel);
                    });

                    group.appendChild(cbListContainer);
                    dynamicFiltersContainer.appendChild(group);
                }
            }
        });

        if (dynamicFiltersContainer.innerHTML === '') {
            dynamicFiltersContainer.innerHTML = '<p class="cx-muted">No text columns to filter by (only numbers).</p>';
        }
    }

    function applyFilters() {
        filteredData = rawData.filter(row => {
            return Object.keys(filterState).every(col => {
                const selectedValues = filterState[col];
                if (!selectedValues || selectedValues.length === 0) return true; // Show all if none ticked
                return selectedValues.includes(String(row[col]));
            });
        });
        updateChart();
    }

    function aggregateData(data, xCol, yCol, chartType) {
        const grouped = {};
        data.forEach(row => {
            const xVal = row[xCol] || 'Unknown';
            const yVal = parseFloat(row[yCol]) || 0;
            if (grouped[xVal] === undefined) grouped[xVal] = 0;
            grouped[xVal] += yVal;
        });

        let sortedKeys = Object.keys(grouped);
        if (['bar', 'treemap', 'pie', 'donut'].includes(chartType)) {
            sortedKeys.sort((a, b) => grouped[b] - grouped[a]);
        } else {
            // Numbers in order; text (months, weeks, names) keeps the order of the rows in the file, as Excel does.
            if (sortedKeys.every(k => k.trim() !== '' && !isNaN(k))) sortedKeys.sort((a, b) => parseFloat(a) - parseFloat(b));
        }

        return {
            x: sortedKeys,
            y: sortedKeys.map(k => grouped[k])
        };
    }

    function hexToRgba(hex, alpha) {
        const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
        hex = hex.replace(shorthandRegex, (m, r, g, b) => r + r + g + g + b + b);
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? `rgba(${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}, ${alpha})` : null;
    }

    async function updateChart() {
        if (rawData.length === 0) return; // nothing opened yet: the first-screen card stays
        if (filteredData.length === 0) {
            Plotly?.purge(gd); exportSvgBtn.disabled = true;
            chartStatus('No rows match the ticked filters. Untick some values to bring rows back.', true);
            return;
        }
        exportSvgBtn.disabled = false;
        if (statusEl.classList.contains('cx-error')) chartStatus(`${filteredData.length.toLocaleString()} of ${rawData.length.toLocaleString()} rows shown`);
        try { await drawLib(); } catch { return; } // the status line says what went wrong

        const type = chartTypeSelect.value;
        const xCol = xAxisSelect.value;
        const yCol = yAxisSelect.value;
        const yCol2 = yAxis2Select.value;

        const v1Color = val1ColorInput.value;
        const v2Color = val2ColorInput.value;

        const labelPos = labelPositionSelect.value;
        const showDash = dashXAxisCheckbox.checked;

        const lblSize = parseInt(labelFontSizeInput.value);
        const lblColor = labelFontColorInput.value;
        const lgndSize = parseInt(legendFontSizeInput.value);
        const lgndColor = legendFontColorInput.value;

        const aggData1 = aggregateData(filteredData, xCol, yCol, type);
        let traces = [];

        const textFontConfig = {
            family: themeFont,
            size: lblSize,
            color: lblColor
        };

        let textArray = labelPos !== 'none' ? aggData1.y.map(val => val.toLocaleString()) : null;
        let scatterMode = labelPos !== 'none' ? 'lines+markers+text' : 'lines+markers';
        let scatterLabelPos = labelPos === 'inside' ? 'bottom center' : 'top center';

        if (type === 'treemap') {
            traces.push({
                labels: aggData1.x, parents: Array(aggData1.x.length).fill(""), values: aggData1.y,
                type: 'treemap', textinfo: labelPos === 'none' ? 'none' : (labelPos === 'outside' ? 'label+value' : 'label'),
                textfont: textFontConfig, tiling: { pad: 3 },
                marker: { colors: treemapColors, line: { width: 2, color: '#ffffff' } }
            });
        }
        else if (type === 'bar') {
            traces.push({
                x: aggData1.x, y: aggData1.y, type: 'bar',
                text: textArray, textposition: labelPos === 'none' ? 'none' : (labelPos === 'inside' ? 'inside' : 'outside'),
                textfont: textFontConfig,
                marker: { color: v1Color },
                cliponaxis: false
            });
        }
        else if (type === 'line' || type === 'scatter') {
            traces.push({
                x: aggData1.x, y: aggData1.y, type: 'scatter',
                mode: type === 'line' ? scatterMode : (labelPos !== 'none' ? 'markers+text' : 'markers'),
                text: textArray, textposition: scatterLabelPos, textfont: textFontConfig,
                marker: { color: v1Color, size: 8 },
                line: { color: v1Color, width: 3 },
                cliponaxis: false
            });
        }
        else if (type === 'area') {
            traces.push({
                x: aggData1.x, y: aggData1.y, type: 'scatter', mode: scatterMode, fill: 'tozeroy',
                text: textArray, textposition: scatterLabelPos, textfont: textFontConfig,
                line: { color: v1Color, width: 3 },
                fillcolor: hexToRgba(v1Color, 0.3),
                marker: { color: v1Color, size: 6 },
                cliponaxis: false
            });
        }
        else if (type === 'area2') {
            const aggData2 = aggregateData(filteredData, xCol, yCol2, type);
            let textArray2 = labelPos !== 'none' ? aggData2.y.map(val => val.toLocaleString()) : null;

            traces.push({
                x: aggData1.x, y: aggData1.y, type: 'scatter', mode: scatterMode, fill: 'tozeroy', name: yCol,
                text: textArray, textposition: scatterLabelPos, textfont: textFontConfig,
                line: { color: v1Color, width: 2 },
                fillcolor: hexToRgba(v1Color, 0.3),
                marker: { color: v1Color, size: 6 },
                cliponaxis: false
            });

            traces.push({
                x: aggData2.x, y: aggData2.y, type: 'scatter', mode: scatterMode, fill: 'tozeroy', name: yCol2,
                text: textArray2, textposition: scatterLabelPos, textfont: textFontConfig,
                line: { color: v2Color, width: 2 },
                fillcolor: hexToRgba(v2Color, 0.3),
                marker: { color: v2Color, size: 6 },
                cliponaxis: false
            });
        }
        else if (type === 'combo') {
            const aggData2 = aggregateData(filteredData, xCol, yCol2, type);
            let textArray2 = labelPos !== 'none' ? aggData2.y.map(val => val.toLocaleString()) : null;

            traces.push({
                x: aggData1.x, y: aggData1.y, type: 'scatter', mode: scatterMode, fill: 'tozeroy', name: yCol + ' (Area)',
                text: textArray, textposition: scatterLabelPos, textfont: textFontConfig,
                line: { color: v1Color, width: 2 },
                fillcolor: hexToRgba(v1Color, 0.3),
                marker: { color: v1Color, size: 6 },
                cliponaxis: false
            });

            traces.push({
                x: aggData2.x, y: aggData2.y, type: 'scatter', mode: scatterMode, name: yCol2 + ' (Line)',
                text: textArray2, textposition: scatterLabelPos, textfont: textFontConfig,
                line: { color: v2Color, width: 3 },
                marker: { color: v2Color, size: 6 },
                cliponaxis: false
            });
        }
        else if (type === 'pie' || type === 'donut') {
            traces.push({
                labels: aggData1.x, values: aggData1.y, type: 'pie', hole: type === 'donut' ? 0.5 : 0,
                textinfo: labelPos === 'none' ? 'none' : (labelPos === 'inside' ? 'label+percent' : 'label+percent+value'),
                textposition: labelPos === 'none' ? 'none' : (labelPos === 'inside' ? 'inside' : 'outside'),
                textfont: textFontConfig, marker: { colors: themeColors, line: { color: '#ffffff', width: 2 } }
            });
        }

        seriesNames = traces.map((t) => t.name || (['pie', 'treemap'].includes(t.type) ? xCol : yCol)); // ids in the editing SVGs

        const layout = {
            font: { family: themeFont, color: themeFg },
            paper_bgcolor: '#ffffff',
            plot_bgcolor: themeBg,
            xaxis: {
                title: xCol,
                gridcolor: '#cbd5e1',
                zerolinecolor: '#94a3b8',
                griddash: showDash ? 'dash' : 'solid',
                gridwidth: showDash ? 2 : 1,
                layer: 'above traces'
            },
            yaxis: {
                title: (type === 'combo' || type === 'area2') ? `${yCol} / ${yCol2}` : yCol,
                gridcolor: '#e2e8f0',
                zerolinecolor: '#cbd5e1',
                layer: 'above traces'
            },
            margin: { t: 60, l: 70, r: 80, b: 80 },
            colorway: themeColors,
            hovermode: 'closest',
            legend: {
                font: { family: themeFont, size: lgndSize, color: lgndColor },
                bgcolor: 'rgba(255,255,255,0.8)'
            }
        };

        Plotly.newPlot(gd, traces, layout, { responsive: true, displayModeBar: false }).then(() => {
            // Gradient fill (js/gradient.js): Plotly redraws on resize, so it is applied again after every draw.
            gd.removeAllListeners?.('plotly_afterplot');
            const paint = () => { if (gradientCheckbox.checked) gradientize(gd.querySelector('.main-svg')); };
            gd.on('plotly_afterplot', paint); paint();
        });
    }

    // target: 'standard' (as before), 'illustrator' or 'canva' (js/chart-svg.js).
    async function exportSVG(target = 'standard') {
        if (!Plotly) return; // the button is enabled only once a chart is drawn
        const opts = { format: 'svg', width: 1000, height: 700, filename: 'analytics_chart_export' };
        if (target === 'standard' && !gradientCheckbox.checked) { await Plotly.downloadImage(gd, opts); chartStatus('SVG downloaded (Standard)'); return; }
        // Plotly draws the export afresh, so the gradient (and the editing build) go into the exported SVG before it is saved.
        const url = await Plotly.toImage(gd, opts);
        const doc = new DOMParser().parseFromString(decodeURIComponent(url.slice(url.indexOf(',') + 1)), 'image/svg+xml');
        if (gradientCheckbox.checked) gradientize(doc.documentElement);
        let name = opts.filename;
        if (target !== 'standard') {
            const r = forEditing(doc, target, seriesNames); name += target === 'illustrator' ? '-illustrator' : '-canva';
            chartStatus(target === 'illustrator'
                ? `SVG for Illustrator: ${r.series} series${r.merged ? `, ${r.merged} area${r.merged > 1 ? 's' : ''} as one shape each` : ''}`
                : `SVG for Canva: ${r.series} series, each a group`);
        } else chartStatus('SVG downloaded (Standard, gradient fill)');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
        a.download = name + '.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }

    // Chart font: kept in this browser; its faces load before the chart redraws.
    {
        const sel = $('chartFont');
        sel.innerHTML = CHART_FONTS.map((f) => `<option>${f}</option>`).join('');
        let saved = null; try { saved = localStorage.getItem('chart-font'); } catch { /* storage off */ }
        if (CHART_FONTS.includes(saved)) sel.value = saved;
        const apply = async () => {
            await Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 14px "${sel.value}"`).catch(() => {})));
            setChartFont(fontStack(sel.value));
        };
        sel.addEventListener('change', () => { try { localStorage.setItem('chart-font', sel.value); } catch { /* not kept */ } apply(); });
        apply();
    }
    // The chart takes the theme's colour values now and whenever the theme changes; every colour box also takes a HEX code.
    applyTheme(currentTheme());
    addEventListener('site-theme', (e) => applyTheme(e.detail));
    root.querySelectorAll('input[type="color"]').forEach(pairHex);
    return { openFile };
}
