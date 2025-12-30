let uploadedData = null;
let mainChart = null;
let barChart = null;
let heatmapChart = null;

const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const controlPanel = document.getElementById('controlPanel');
const resultsSection = document.getElementById('resultsSection');
const countrySelect = document.getElementById('countrySelect');
const indicatorSelect = document.getElementById('indicatorSelect');
const yearSlider = document.getElementById('yearSlider');
const yearValue = document.getElementById('yearValue');
const edaBtn = document.getElementById('edaBtn');
const forecastBtn = document.getElementById('forecastBtn');
const compareCountriesBtn = document.getElementById('compareCountriesBtn');
const compareIndicatorsBtn = document.getElementById('compareIndicatorsBtn');
const compareModal = document.getElementById('compareModal');
const modalClose = document.querySelector('.close');
const modalConfirm = document.getElementById('modalConfirm');

fileInput.addEventListener('change', handleFileUpload);
yearSlider.addEventListener('input', (e) => {
    yearValue.textContent = e.target.value;
});
edaBtn.addEventListener('click', performEDA);
forecastBtn.addEventListener('click', generateForecast);
compareCountriesBtn.addEventListener('click', () => openCompareModal('countries'));
compareIndicatorsBtn.addEventListener('click', () => openCompareModal('indicators'));
modalClose.addEventListener('click', () => compareModal.style.display = 'none');
modalConfirm.addEventListener('click', handleCompareConfirm);

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        e.target.classList.add('active');
        document.getElementById(e.target.dataset.tab).classList.add('active');
    });
});

async function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            uploadedData = data;
            fileInfo.innerHTML = `✓ ${file.name} (${data.rows} rows)`;
            controlPanel.style.display = 'block';
            populateSelects(data);
        } else {
            fileInfo.innerHTML = `✗ Error: ${data.error}`;
        }
    } catch (error) {
        fileInfo.innerHTML = `✗ Upload failed: ${error.message}`;
    }
}

function populateSelects(data) {
    countrySelect.innerHTML = '<option value="">All Countries</option>';
    data.countries.forEach(country => {
        const option = document.createElement('option');
        option.value = country;
        option.textContent = country;
        countrySelect.appendChild(option);
    });

    indicatorSelect.innerHTML = '';
    data.indicators.forEach(indicator => {
        const option = document.createElement('option');
        option.value = indicator;
        option.textContent = indicator;
        indicatorSelect.appendChild(option);
    });
}

async function performEDA() {
    try {
        const response = await fetch('/eda', { method: 'POST' });
        const data = await response.json();

        displayEDASummary(data);
        displayCorrelationHeatmap(data.correlation);
        resultsSection.style.display = 'block';
        document.querySelector('[data-tab="eda"]').click();
    } catch (error) {
        alert('EDA failed: ' + error.message);
    }
}

function displayEDASummary(data) {
    const summaryGrid = document.getElementById('summaryGrid');
    summaryGrid.innerHTML = '';

    const stats = ['mean', 'std', 'min', 'max'];
    const describe = data.describe;

    for (const indicator in describe) {
        const card = document.createElement('div');
        card.className = 'summary-card';
        card.innerHTML = `
            <h3>${indicator}</h3>
            ${stats.map(stat => `
                <div class="stat">
                    <span class="stat-label">${stat.toUpperCase()}</span>
                    <span class="stat-value">${describe[indicator][stat]?.toFixed(2) || 'N/A'}</span>
                </div>
            `).join('')}
        `;
        summaryGrid.appendChild(card);
    }

    const missingCard = document.createElement('div');
    missingCard.className = 'summary-card';
    missingCard.innerHTML = `
        <h3>Missing Values</h3>
        ${Object.entries(data.missing).map(([col, count]) => `
            <div class="stat">
                <span class="stat-label">${col}</span>
                <span class="stat-value">${count}</span>
            </div>
        `).join('')}
    `;
    summaryGrid.appendChild(missingCard);
}

function displayCorrelationHeatmap(correlation) {
    const ctx = document.getElementById('heatmapChart');
    
    if (heatmapChart) {
        heatmapChart.destroy();
    }

    const labels = Object.keys(correlation);
    const data = [];

    labels.forEach((label1, i) => {
        labels.forEach((label2, j) => {
            data.push({
                x: label2,
                y: label1,
                v: correlation[label1][label2]
            });
        });
    });

    heatmapChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: labels.map((label, i) => ({
                label: label,
                data: labels.map(l => correlation[label][l]),
                backgroundColor: labels.map(l => {
                    const val = correlation[label][l];
                    const alpha = Math.abs(val);
                    return val >= 0 ? `rgba(102, 126, 234, ${alpha})` : `rgba(234, 102, 126, ${alpha})`;
                })
            }))
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                title: {
                    display: true,
                    text: 'Correlation Matrix',
                    color: '#e0e0e0',
                    font: { size: 18 }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                },
                y: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            }
        }
    });
}

async function generateForecast() {
    const country = countrySelect.value;
    const indicator = indicatorSelect.value;
    const years = parseInt(yearSlider.value);

    if (!indicator) {
        alert('Please select an indicator');
        return;
    }

    try {
        const response = await fetch('/forecast', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ country, indicator, years })
        });

        const data = await response.json();
        displayForecastCharts(data, indicator);
        resultsSection.style.display = 'block';
        document.querySelector('[data-tab="charts"]').click();
    } catch (error) {
        alert('Forecast failed: ' + error.message);
    }
}

function displayForecastCharts(data, indicator) {
    const ctx1 = document.getElementById('mainChart');
    const ctx2 = document.getElementById('barChart');

    if (mainChart) mainChart.destroy();
    if (barChart) barChart.destroy();

    const allYears = [...data.historical.years, ...data.forecast.years];
    const allActual = [...data.historical.actual, ...Array(data.forecast.years.length).fill(null)];
    const allPredicted = [...data.historical.predicted, ...data.forecast.predicted];

    mainChart = new Chart(ctx1, {
        type: 'line',
        data: {
            labels: allYears,
            datasets: [
                {
                    label: 'Actual',
                    data: allActual,
                    borderColor: '#4ade80',
                    backgroundColor: 'rgba(74, 222, 128, 0.1)',
                    tension: 0.4,
                    pointRadius: 4
                },
                {
                    label: 'Predicted',
                    data: allPredicted,
                    borderColor: '#667eea',
                    backgroundColor: 'rgba(102, 126, 234, 0.1)',
                    borderDash: [5, 5],
                    tension: 0.4,
                    pointRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#e0e0e0', font: { size: 14 } }
                },
                title: {
                    display: true,
                    text: `${indicator} - Forecast vs Actual`,
                    color: '#e0e0e0',
                    font: { size: 18 }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                },
                y: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            }
        }
    });

    barChart = new Chart(ctx2, {
        type: 'bar',
        data: {
            labels: data.forecast.years,
            datasets: [{
                label: 'Forecast',
                data: data.forecast.predicted,
                backgroundColor: 'rgba(102, 126, 234, 0.6)',
                borderColor: '#667eea',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#e0e0e0', font: { size: 14 } }
                },
                title: {
                    display: true,
                    text: `Future Predictions - ${indicator}`,
                    color: '#e0e0e0',
                    font: { size: 18 }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                },
                y: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            }
        }
    });
}

let compareMode = null;

function openCompareModal(mode) {
    compareMode = mode;
    const modalTitle = document.getElementById('modalTitle');
    const modalBody = document.getElementById('modalBody');

    if (mode === 'countries') {
        modalTitle.textContent = 'Select Countries to Compare';
        modalBody.innerHTML = `
            <div class="checkbox-group">
                ${uploadedData.countries.map(country => `
                    <div class="checkbox-item">
                        <input type="checkbox" id="cmp_${country}" value="${country}">
                        <label for="cmp_${country}">${country}</label>
                    </div>
                `).join('')}
            </div>
        `;
    } else {
        modalTitle.textContent = 'Select Indicators to Compare';
        modalBody.innerHTML = `
            <div class="checkbox-group">
                ${uploadedData.indicators.map(indicator => `
                    <div class="checkbox-item">
                        <input type="checkbox" id="cmp_${indicator}" value="${indicator}">
                        <label for="cmp_${indicator}">${indicator}</label>
                    </div>
                `).join('')}
            </div>
        `;
    }

    compareModal.style.display = 'block';
}

async function handleCompareConfirm() {
    const selected = Array.from(document.querySelectorAll('#modalBody input:checked')).map(cb => cb.value);

    if (selected.length < 2) {
        alert('Please select at least 2 items to compare');
        return;
    }

    compareModal.style.display = 'none';

    if (compareMode === 'countries') {
        await compareCountries(selected);
    } else {
        await compareIndicators(selected);
    }
}

async function compareCountries(countries) {
    const indicator = indicatorSelect.value;
    if (!indicator) {
        alert('Please select an indicator');
        return;
    }

    try {
        const response = await fetch('/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ countries, indicator })
        });

        const data = await response.json();
        displayComparisonChart(data, indicator, 'Countries');
    } catch (error) {
        alert('Comparison failed: ' + error.message);
    }
}

async function compareIndicators(indicators) {
    const country = countrySelect.value;

    try {
        const response = await fetch('/indicators_compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ country, indicators })
        });

        const data = await response.json();
        displayComparisonChart(data, country || 'All Countries', 'Indicators');
    } catch (error) {
        alert('Comparison failed: ' + error.message);
    }
}

function displayComparisonChart(data, title, type) {
    const ctx = document.getElementById('mainChart');
    if (mainChart) mainChart.destroy();

    const colors = ['#667eea', '#4ade80', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

    const datasets = Object.keys(data).map((key, i) => ({
        label: key,
        data: data[key].values,
        borderColor: colors[i % colors.length],
        backgroundColor: colors[i % colors.length] + '20',
        tension: 0.4,
        pointRadius: 4
    }));

    const allYears = [...new Set(Object.values(data).flatMap(d => d.years))].sort();

    mainChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: allYears,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: '#e0e0e0', font: { size: 14 } }
                },
                title: {
                    display: true,
                    text: `${type} Comparison - ${title}`,
                    color: '#e0e0e0',
                    font: { size: 18 }
                }
            },
            scales: {
                x: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                },
                y: {
                    ticks: { color: '#888' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            }
        }
    });

    resultsSection.style.display = 'block';
    document.querySelector('[data-tab="charts"]').click();
}