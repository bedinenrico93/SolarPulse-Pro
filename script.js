import english from './lang/en.js';

const localeNames = {
    "en": "English",
    "ar": "العربية",
    "bg": "Български",
    "bn": "বাংলা",
    "cs": "Čeština",
    "da": "Dansk",
    "de": "Deutsch",
    "el": "Ελληνικά",
    "es": "Español",
    "fa": "فارسی",
    "fil": "Filipino",
    "fr": "Français",
    "hi": "हिन्दी",
    "hu": "Magyar",
    "id": "Bahasa Indonesia",
    "it": "Italiano",
    "ja": "日本語",
    "ko": "한국어",
    "ms": "Bahasa Melayu",
    "nl": "Nederlands",
    "pl": "Polski",
    "pt": "Português",
    "pt-BR": "Português (Brasil)",
    "ro": "Română",
    "ru": "Русский",
    "sk": "Slovenčina",
    "sr": "Српски",
    "sv": "Svenska",
    "th": "ไทย",
    "tr": "Türkçe",
    "uk": "Українська",
    "ur": "اردو",
    "vi": "Tiếng Việt",
    "zh-Hans": "简体中文",
    "zh-Hant": "繁體中文"
};

const defaultLocale = 'en';
const languageStorageKey = 'solarpulse_language';
const rtlLocales = new Set(['ar', 'fa', 'ur']);
const forecastHours = [8, 10, 12, 14, 16, 18];
const icons = {
    coffee: '☕', gpsButton: '🛰️', pvTitle: '⚡', loadTitle: '⚙️', chartTitle: '📈',
    gpsIdle: '📍', gpsLocating: '🛰️', gpsLoading: '🌐', gpsUnavailable: '❌',
    gpsError: '⚠️', gpsDenied: '⚠️', weatherNight: '🌙', weatherSunny: '☀️',
    weatherPartlyCloudy: '⛅', weatherRain: '🌧️', weatherSnow: '🌨️',
    weatherStorm: '⛈️', weatherCloudy: '☁️', loadEnough: '✅',
    loadPartial: '⚠️', loadNone: '❌'
};

const languageSelect = document.getElementById('languageSelect');
const valProduction = document.getElementById('valProduction');
const valSavings = document.getElementById('valSavings');
const descWeather = document.getElementById('descWeather');
const descKwhToday = document.getElementById('descKwhToday');
const inputPower = document.getElementById('inputPower');
const inputTariff = document.getElementById('inputTariff');
const weatherCondition = document.getElementById('weatherCondition');
const weatherTemp = document.getElementById('weatherTemp');
const applianceSelect = document.getElementById('applianceSelect');
const optimizeResult = document.getElementById('optimizeResult');
const optimizeText = document.getElementById('optimizeText');
const valMonthlySavings = document.getElementById('valMonthlySavings');
const visitCount = document.getElementById('visitCount');

let currentLang = defaultLocale;
let messages = english;
let languageRequest = 0;
let currentIrradiancePercent = 65;
let hourlyFactors = [0.18, 0.52, 0.78, 0.72, 0.38, 0.10];
let currentProductionKw = 0;
let weather = { key: 'gpsIdle' };
let applianceResult = null;

function matchLocale(tag) {
    try {
        const locale = new Intl.Locale(tag);
        if (locale.language === 'zh') {
            return locale.maximize().script === 'Hant' ? 'zh-Hant' : 'zh-Hans';
        }
        if (locale.language === 'pt' && locale.region === 'BR') return 'pt-BR';
        if (locale.language === 'tl') return 'fil';
        if (Object.hasOwn(localeNames, locale.language)) return locale.language;
    } catch {
        // Ignore invalid locale identifiers.
    }
    return null;
}

function readInitialLanguage() {
    try {
        const saved = localStorage.getItem(languageStorageKey);
        if (Object.hasOwn(localeNames, saved)) return saved;
    } catch {
        // Browser preferences still work when storage is disabled.
    }
    const preferences = [...(navigator.languages || []), navigator.language].filter(Boolean);
    return preferences.map(matchLocale).find(Boolean) || defaultLocale;
}

function text(key, values = {}) {
    const message = messages[key] ?? english[key];
    return message.replace(/\{(\w+)\}/g, (_, name) => '\u2068' + values[name] + '\u2069');
}

function label(key, values) {
    const message = text(key, values);
    return icons[key] ? icons[key] + ' ' + message : message;
}

function formatNumber(number, digits) {
    return new Intl.NumberFormat(currentLang, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
    }).format(number);
}

function formatUnit(number, digits, unit) {
    return formatNumber(number, digits) + '\u00a0' + unit;
}

function formatMoney(number) {
    return new Intl.NumberFormat(currentLang, { style: 'currency', currency: 'EUR' }).format(number);
}

function formatPercent(number) {
    return new Intl.NumberFormat(currentLang, { style: 'percent' }).format(number / 100);
}

function incrementVisits() {
    try {
        const stored = Number.parseInt(localStorage.getItem('solarpulse_visits'), 10);
        const count = Number.isFinite(stored) ? stored + 1 : 1420;
        localStorage.setItem('solarpulse_visits', count);
        return count;
    } catch {
        return null;
    }
}

const visits = incrementVisits();

const hourlyChart = typeof Chart === 'function'
    ? new Chart(document.getElementById('hourlyChart').getContext('2d'), {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: '',
                data: [],
                borderColor: '#f59e0b',
                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                fill: true,
                tension: 0.4,
                borderWidth: 2,
                pointRadius: 3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: '#1e293b' },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            }
        }
    })
    : null;

function renderLanguage() {
    const direction = rtlLocales.has(currentLang) ? 'rtl' : 'ltr';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = direction;
    languageSelect.value = currentLang;
    languageSelect.setAttribute('aria-label', text('language'));
    document.querySelectorAll('[data-i18n]').forEach(element => {
        element.textContent = label(element.dataset.i18n);
    });
    for (const option of applianceSelect.options) {
        const power = formatUnit(Number(option.value), 1, 'kW');
        option.textContent = text(option.dataset.appliance) + ' (\u2068' + power + '\u2069)';
    }
    visitCount.textContent = visits === null ? text('online') : formatNumber(visits, 0);

    if (hourlyChart) {
        const time = new Intl.DateTimeFormat(currentLang, {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: 'UTC'
        });
        hourlyChart.data.labels = forecastHours.map(hour => time.format(Date.UTC(2025, 0, 1, hour)));
        hourlyChart.data.datasets[0].label = text('chartSeries');
        hourlyChart.options.locale = currentLang;
        hourlyChart.options.plugins.tooltip = { rtl: direction === 'rtl', textDirection: direction };
    }
    updateSimulation();
    const tooltip = hourlyChart?.tooltip;
    const active = tooltip?.getActiveElements();
    if (active?.length) {
        // Chart.js caches the text while the same point stays active.
        const position = { x: tooltip.caretX, y: tooltip.caretY };
        tooltip.setActiveElements([], position);
        tooltip.setActiveElements(active, position);
        hourlyChart.render();
    }
    renderWeather();
    renderApplianceResult();
}

async function setLanguage(locale, remember = false) {
    const request = ++languageRequest;
    let nextLocale = locale;
    let nextMessages = english;
    languageSelect.value = locale;
    if (nextLocale !== defaultLocale) {
        try {
            nextMessages = (await import('./lang/' + nextLocale + '.js')).default;
        } catch {
            nextLocale = defaultLocale;
        }
    }
    if (request !== languageRequest) return;

    currentLang = nextLocale;
    messages = nextMessages;
    renderLanguage();
    if (remember && nextLocale === locale) {
        try {
            localStorage.setItem(languageStorageKey, locale);
        } catch {
            // The chosen language still applies for this page.
        }
    }
}

function weatherKey(code, isDay) {
    const hour = new Date().getHours();
    if (hour < 6 || hour >= 20 || isDay === 0) return 'weatherNight';
    if (code === 0) return 'weatherSunny';
    if (code >= 1 && code <= 3) return 'weatherPartlyCloudy';
    if (code >= 51 && code <= 67) return 'weatherRain';
    if (code >= 71 && code <= 77) return 'weatherSnow';
    if (code >= 95) return 'weatherStorm';
    return 'weatherCloudy';
}

function renderWeather() {
    weatherCondition.textContent = weather.key
        ? label(weather.key)
        : '📍 ' + label(weatherKey(weather.code, weather.isDay));
    weatherTemp.textContent = weather.key ? '--°C' : formatUnit(weather.temperature, 1, '°C');
}

function setWeather(nextWeather) {
    weather = nextWeather;
    renderWeather();
}

document.getElementById('btnGps').addEventListener('click', () => {
    if (!navigator.geolocation) {
        setWeather({ key: 'gpsUnavailable' });
        return;
    }
    setWeather({ key: 'gpsLocating' });
    navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
            setWeather({ key: 'gpsLoading' });
            try {
                const url = new URL('https://api.open-meteo.com/v1/forecast');
                url.search = new URLSearchParams({
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                    current: 'temperature_2m,weather_code,is_day',
                    hourly: 'shortwave_radiation',
                    timezone: 'auto',
                    forecast_days: '1'
                });
                const response = await fetch(url);
                if (!response.ok) throw new Error('Weather request failed');
                const data = await response.json();
                const current = data.current;
                const radiation = data.hourly.shortwave_radiation;
                hourlyFactors = forecastHours.map(hour => Math.min(1, ((radiation[hour] || 0) / 1000) * 0.85));
                currentIrradiancePercent = Math.max(10, Math.round(Math.max(...hourlyFactors) * 100));
                setWeather({
                    code: current.weather_code,
                    isDay: current.is_day,
                    temperature: current.temperature_2m
                });
            } catch {
                setWeather({ key: 'gpsError' });
            }
            updateSimulation();
        },
        () => {
            setWeather({ key: 'gpsDenied' });
            updateSimulation();
        },
        { timeout: 10000 }
    );
});

function updateSimulation() {
    const powerKw = Number.parseFloat(inputPower.value) || 4.1;
    const tariff = Number.parseFloat(inputTariff.value) || 0.28;
    const hour = new Date().getHours();
    const isNight = hour < 6 || hour >= 20;
    const hourlyData = hourlyFactors.map(factor => Number((powerKw * factor).toFixed(2)));
    if (hourlyChart) {
        hourlyChart.data.datasets[0].data = hourlyData;
        hourlyChart.update();
    }

    const hourMultiplier = Math.sin(((hour - 6) / 14) * Math.PI);
    const production = isNight ? 0
        : powerKw * (currentIrradiancePercent / 100) * Math.max(0.15, hourMultiplier);
    currentProductionKw = Number(production.toFixed(2));
    valProduction.textContent = formatUnit(currentProductionKw, 2, 'kW');
    descWeather.textContent = text(isNight ? 'nightPeak' : 'irradiance', {
        percent: formatPercent(currentIrradiancePercent)
    });

    const energyKwh = hourlyData.reduce((sum, power) => sum + power * 2, 0);
    const savings = energyKwh * tariff;
    valSavings.textContent = formatMoney(savings);
    descKwhToday.textContent = text('dailyYield', { energy: formatUnit(energyKwh, 1, 'kWh') });
    valMonthlySavings.textContent = formatMoney(savings * 30);
}

const resultStyles = {
    loadEnough: ['rgba(34, 197, 94, 0.12)', '#22c55e'],
    loadPartial: ['rgba(245, 158, 11, 0.12)', '#f59e0b'],
    loadNone: ['rgba(248, 113, 113, 0.12)', '#f87171']
};

function renderApplianceResult() {
    if (!applianceResult) return;

    const { production, appliance, key } = applianceResult;
    const [background, borderColor] = resultStyles[key];
    optimizeResult.style.background = background;
    optimizeResult.style.borderColor = borderColor;
    optimizeResult.classList.remove('hidden');
    optimizeText.textContent = label(key, {
        production: formatUnit(production, 2, 'kW'),
        appliance: formatUnit(appliance, 1, 'kW'),
        deficit: formatUnit(appliance - production, 2, 'kW')
    });
}

document.getElementById('btnOptimize').addEventListener('click', () => {
    const appliance = Number(applianceSelect.value);
    const production = currentProductionKw;
    const key = production >= appliance ? 'loadEnough'
        : production > 0 ? 'loadPartial' : 'loadNone';
    applianceResult = { key, appliance, production };
    renderApplianceResult();
});

inputPower.addEventListener('input', updateSimulation);
inputTariff.addEventListener('input', updateSimulation);
languageSelect.replaceChildren(...Object.entries(localeNames).map(([locale, name]) => {
    const option = new Option(name, locale);
    option.lang = locale;
    option.dir = rtlLocales.has(locale) ? 'rtl' : 'ltr';
    return option;
}));
languageSelect.addEventListener('change', () => setLanguage(languageSelect.value, true));
setLanguage(readInitialLanguage());

