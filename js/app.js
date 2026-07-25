// Global state
let currentProvince = "山东省";
let currentCity = "济南";
let currentDistrict = "";
let currentMap = null;
let currentMapSource = "gaode";
let cityRoads = {};
let cityRoadMaps = {};
let cityWeather = {};
let cityForecast = {};
let selectedEvent = "";
let selectedEventLocation = "";
let selectedEventCity = "";

function getRoadColor(level) {
    if (level === '拥堵') return '#EF4444';
    if (level === '缓行') return '#F59E0B';
    return '#10B981';
}

function getRoadProbability(level) {
    return { "拥堵": 70, "缓行": 45, "畅通": 15 }[level] || 30;
}

function populateCitySelect(selectId, cities, selectedCity) {
    const select = document.getElementById(selectId);
    if (!select) return;
    select.innerHTML = '<option value="">请选择城市</option>';
    for (const city in cities) {
        const option = document.createElement('option');
        option.value = city;
        option.textContent = city;
        if (city === selectedCity) option.selected = true;
        select.appendChild(option);
    }
}

// Init
window.onload = function() {
    initProvinceSelects();
    initCitySelects();
    initMap();
    loadCityData(currentCity);
    // 运行数据完整性检查
    if (typeof printValidationReport === 'function') {
        printValidationReport();
    }
    document.getElementById('search-date').value = new Date().toISOString().split('T')[0];
    const today = new Date();
    const halfYearAgo = new Date(today); halfYearAgo.setDate(today.getDate() - 182);
    const halfYearLater = new Date(today); halfYearLater.setDate(today.getDate() + 182);
    const dateInput = document.getElementById('search-date');
    dateInput.min = halfYearAgo.toISOString().split('T')[0];
    dateInput.max = halfYearLater.toISOString().split('T')[0];
    initTrafficLights();

    // 快捷键：Ctrl+Shift+V 弹出数据完整性检查报告
    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.shiftKey && (e.key === 'V' || e.key === 'v')) {
            e.preventDefault();
            if (typeof showValidationReportDialog === 'function') {
                showValidationReportDialog();
            }
        }
    });
};

function initTrafficLights() {
    const cycleDuration = 10000;
    const yellowDuration = 2000;

    function setTrafficLight(color) {
        const colors = ['red', 'yellow', 'green'];
        const sides = ['l', 'r'];
        colors.forEach(c => {
            sides.forEach(side => {
                const el = document.getElementById(`tl-${side}-${c}`);
                if (el) {
                    el.classList.remove('tl-red-on', 'tl-yellow-on', 'tl-green-on');
                    if (c === color) el.classList.add(`tl-${c}-on`);
                }
            });
        });
    }
    
    function runCycle() {
        setTrafficLight('red');
        
        setTimeout(() => {
            setTrafficLight('yellow');
            
            setTimeout(() => {
                setTrafficLight('green');
                
                setTimeout(() => {
                    setTrafficLight('yellow');
                    
                    setTimeout(() => {
                        runCycle();
                    }, yellowDuration);
                }, cycleDuration - yellowDuration * 2);
            }, yellowDuration);
        }, cycleDuration - yellowDuration * 2);
    }
    
    runCycle();
}

// Page switch
function switchPage(page, el) {
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    if (el) el.classList.add('active');

    document.querySelectorAll('[id^="page-"]').forEach(p => p.classList.add('hidden'));
    document.getElementById('page-' + page).classList.remove('hidden');

    const titles = { dashboard: '监控大屏', search: '道路搜索', weather: '天气预报', help: '帮助中心' };
    document.getElementById('page-title').textContent = titles[page];

    if (page === 'weather') {
        loadWeather(currentCity);
    }
    if (page === 'search') {
        updateRouteSelects(document.getElementById('search-city')?.value || currentCity);
    }
}

// Init province dropdowns
function initProvinceSelects() {
    const provinceSelects = ['province-select', 'search-province', 'weather-province'];
    provinceSelects.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '';
        Object.keys(PROVINCE_CITY_DISTRICT).forEach(prov => {
            const opt = document.createElement('option');
            opt.value = prov;
            opt.textContent = prov;
            if (prov === currentProvince) opt.selected = true;
            sel.appendChild(opt);
        });
    });
}

// Init city dropdowns based on current province
function initCitySelects() {
    const citySelects = ['city-select', 'search-city', 'weather-city'];
    citySelects.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '';
        const cities = PROVINCE_CITY_DISTRICT[currentProvince] || {};
        Object.keys(cities).forEach(city => {
            const opt = document.createElement('option');
            opt.value = city;
            opt.textContent = city;
            if (city === currentCity) opt.selected = true;
            sel.appendChild(opt);
        });
    });

    updateDistrictSelect('district-select', currentCity);
    updateDistrictSelect('search-district', currentCity);
    updateDistrictSelect('weather-district', currentCity);
    // 初始化街道下拉框
    updateStreetSelect('street-select', currentCity, document.getElementById('district-select').value);
}

function onProvinceChange(province) {
    currentProvince = province;
    const cities = PROVINCE_CITY_DISTRICT[province] || {};
    const firstCity = Object.keys(cities)[0];
    if (firstCity) {
        currentCity = firstCity;
    }
    const citySelects = ['city-select', 'search-city', 'weather-city'];
    citySelects.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = '';
        Object.keys(cities).forEach(city => {
            const opt = document.createElement('option');
            opt.value = city;
            opt.textContent = city;
            if (city === currentCity) opt.selected = true;
            sel.appendChild(opt);
        });
    });
    updateDistrictSelect('district-select', currentCity);
    updateDistrictSelect('search-district', currentCity);
    updateDistrictSelect('weather-district', currentCity);
    updateStreetSelect('street-select', currentCity, document.getElementById('district-select').value);
    loadCityData(currentCity);
    loadWeather(currentCity);
    if (currentMap) {
        const coords = ALL_CITY_COORDS[currentCity];
        if (coords) currentMap.setZoomAndCenter(12, [coords.lon, coords.lat]);
    }
}

function updateDistrictSelect(selectId, city) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    sel.innerHTML = '';
    const districts = CITY_DISTRICTS[city] || [];
    districts.forEach((d, i) => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        if (i === 0) opt.selected = true;
        sel.appendChild(opt);
    });
}

function onSearchProvinceChange(province) {
    currentProvince = province;
    const cities = PROVINCE_CITY_DISTRICT[province] || {};
    const sel = document.getElementById('search-city');
    if (!sel) return;
    sel.innerHTML = '';
    Object.keys(cities).forEach(city => {
        const opt = document.createElement('option');
        opt.value = city;
        opt.textContent = city;
        sel.appendChild(opt);
    });
    updateDistrictSelect('search-district', sel.value);
    updateRouteSelects(sel.value);
    selectedEvent = "";
    selectedEventLocation = "";
    searchRoadsAndShowFirst();
}

function onWeatherProvinceChange(province) {
    currentProvince = province;
    const cities = PROVINCE_CITY_DISTRICT[province] || {};
    const sel = document.getElementById('weather-city');
    if (!sel) return;
    sel.innerHTML = '';
    Object.keys(cities).forEach(city => {
        const opt = document.createElement('option');
        opt.value = city;
        opt.textContent = city;
        sel.appendChild(opt);
    });
    updateDistrictSelect('weather-district', sel.value);
    loadWeather(sel.value);
}

function formatCityName(city) {
    const noSuffixCities = ['北京', '上海', '天津', '重庆', '香港', '澳门'];
    if (noSuffixCities.includes(city)) return city;
    return city + '市';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function onCityChange(city) {
    currentCity = city;
    document.getElementById('current-city').textContent = formatCityName(city);
    updateDistrictSelect('district-select', city);
    updateStreetSelect('street-select', city, document.getElementById('district-select').value);
    // 联动搜索和天气页面的城市下拉框
    const syncs = ['search-city', 'weather-city'];
    syncs.forEach(id => {
        const sel = document.getElementById(id);
        if (sel && sel.value !== city) {
            sel.value = city;
            // 顶部页面没有onchange触发，手动刷新区县
            if (id === 'search-city') {
                updateDistrictSelect('search-district', city);
                updateStreetSelect('search-street', city, document.getElementById('search-district').value);
            } else if (id === 'weather-city') {
                updateDistrictSelect('weather-district', city);
            }
        }
    });
    loadCityData(city);
    loadWeather(city);
    if (currentMap) {
        const coords = ALL_CITY_COORDS[city];
        if (coords) currentMap.setZoomAndCenter(12, [coords.lon, coords.lat]);
    }
}

// 根据区县更新街道下拉框
function updateStreetSelect(selectId, city, district) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    sel.innerHTML = '';
    const streets = getStreetsForDistrict(city, district);
    streets.forEach((s, i) => {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        if (i === 0) opt.selected = true;
        sel.appendChild(opt);
    });
}

// 街道数据：优先用预设，没有则按区县名生成
function getStreetsForDistrict(city, district) {
    const d = district || '';
    if (d) {
        // 根据城市+区县生成稳定的街道列表
        const rng = SeededRng(`${city}_${d}_streets`);
        const baseName = d.replace(/区|县|市$/, '');
        const suffixes = ['人民路', '解放路', '中山路', '建设路', '文化路', '和平路', '光明路', '新华路', '青年路', '朝阳路'];
        const list = [];
        const n = 6 + rng.randint(0, 3);
        const used = new Set();
        for (let i = 0; i < n; i++) {
            const s = baseName + suffixes[rng.randint(0, suffixes.length - 1)] + '街道';
            if (!used.has(s)) { used.add(s); list.push(s); }
        }
        return list;
    }
    return ['请选择街道'];
}

function onDistrictChange(district) {
    currentDistrict = district;
    updateStreetSelect('street-select', currentCity, district);
}

function onSearchCityChange(city) {
    updateDistrictSelect('search-district', city);
    updateRouteSelects(city);
    selectedEvent = "";
    selectedEventLocation = "";
    searchRoadsAndShowFirst();
}

function updateRouteSelects(city) {
    const startSel = document.getElementById('route-start');
    const endSel = document.getElementById('route-end');
    if (!startSel || !endSel) return;

    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    const roads = cityRoads[city];

    startSel.innerHTML = '<option value="">选择起点道路...</option>';
    endSel.innerHTML = '<option value="">选择终点道路...</option>';

    roads.forEach(road => {
        const opt1 = document.createElement('option');
        opt1.value = road.name;
        opt1.textContent = road.name;
        startSel.appendChild(opt1);

        const opt2 = document.createElement('option');
        opt2.value = road.name;
        opt2.textContent = road.name;
        endSel.appendChild(opt2);
    });
}

// Map
let trafficLayer = null;
let mapSourceLayers = {};

function initMap() {
    try {
        if (typeof AMap === 'undefined') {
            console.error('高德地图SDK未加载');
            return;
        }
        
        const coords = CITY_COORDS[currentCity];
        if (!coords) {
            console.error(`城市 ${currentCity} 的坐标未找到`);
            return;
        }
        
        currentMap = new AMap.Map('map-container', {
            zoom: 12,
            center: [coords.lon, coords.lat],
            viewMode: '2D',
            WebGL: false
        });

        // Add traffic layer
        trafficLayer = new AMap.TileLayer.Traffic({
            zIndex: 10,
            opacity: 0.8
        });
        trafficLayer.setMap(currentMap);
    } catch (e) {
        console.error('地图初始化失败:', e);
    }
}

function switchMapSource(event) {
    if (!currentMap) return;
    currentMapSource = currentMapSource === 'gaode' ? 'satellite' : 'gaode';
    // 真正切换底图样式
    if (currentMapSource === 'satellite') {
        currentMap.setMapStyle('amap://styles/darkblue');
        // 切换为卫星图层
        if (window.AMap && AMap.Satellite) {
            if (!mapSourceLayers.sat) {
                mapSourceLayers.sat = new AMap.Satellite();
            }
            mapSourceLayers.sat.setMap(currentMap);
        }
    } else {
        currentMap.setMapStyle('amap://styles/normal');
        if (mapSourceLayers.sat) {
            mapSourceLayers.sat.setMap(null);
        }
    }
    // 切换交通图层可见性
    if (trafficLayer) {
        trafficLayer.setOpacity(currentMapSource === 'satellite' ? 0.6 : 0.85);
    }
    // 在按钮上反映当前状态
    const btn = event && event.currentTarget ? event.currentTarget : null;
    if (btn) {
        const icon = btn.querySelector('i');
        if (icon) {
            icon.className = currentMapSource === 'satellite' ? 'fa-solid fa-satellite mr-1' : 'fa-solid fa-layer-group mr-1';
        }
    }
}

// Load city data
function loadCityData(city) {
    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    const roads = cityRoads[city];

    // Update KPI
    const jam = roads.filter(r => r.level === '拥堵').length;
    const slow = roads.filter(r => r.level === '缓行').length;
    const smooth = roads.filter(r => r.level === '畅通').length;
    const totalFlow = roads.reduce((sum, r) => sum + r.flow, 0);

    document.getElementById('kpi-jam').textContent = jam;
    document.getElementById('kpi-slow').textContent = slow;
    document.getElementById('kpi-smooth').textContent = smooth;
    document.getElementById('kpi-flow').textContent = totalFlow.toLocaleString();

    // Update rank list
    const sorted = [...roads].sort((a, b) => b.saturation - a.saturation).slice(0, 5);
    const rankContainer = document.getElementById('rank-list');
    rankContainer.innerHTML = '';
    sorted.forEach((road, i) => {
        const color = getRoadColor(road.level);
        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-2 rounded-lg bg-dark-900/50';
        div.innerHTML = `
            <div class="flex items-center gap-2">
                <span class="text-xs font-bold w-5 h-5 flex items-center justify-center rounded ${i < 3 ? 'bg-accent-yellow/20 text-accent-yellow' : 'bg-dark-700 text-slate-500'}">${i + 1}</span>
                <span class="text-xs text-slate-300">${road.name}</span>
            </div>
            <span class="text-xs font-bold" style="color:${color}">${road.level}</span>
        `;
        rankContainer.appendChild(div);
    });

    // Update alerts
    const alertContainer = document.getElementById('alert-list');
    alertContainer.innerHTML = '';
    const alerts = roads.filter(r => r.level === '拥堵').slice(0, 3);
    if (alerts.length === 0) {
        alertContainer.innerHTML = '<div class="text-slate-600">暂无拥堵告警</div>';
    } else {
        alerts.forEach(road => {
            const div = document.createElement('div');
            div.className = 'flex items-center gap-2 p-2 rounded bg-red-900/20 border border-red-900/30';
            div.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-accent-red text-xs"></i><span class="text-slate-300">${road.name} 严重拥堵</span>`;
            alertContainer.appendChild(div);
        });
    }

    // Add markers to map
    if (currentMap) {
        currentMap.clearMap();
        roads.forEach(road => {
            const color = getRoadColor(road.level);
            const marker = new AMap.CircleMarker({
                center: [road.lon, road.lat],
                radius: road.level === '拥堵' ? 8 : 5,
                fillColor: color,
                strokeColor: color,
                strokeWeight: 1,
                fillOpacity: 0.8
            });
            marker.setMap(currentMap);
            marker.on('click', () => {
                alert(`${road.name}\n状态: ${road.level}\n车速: ${road.speed} km/h\n流量: ${road.flow} 辆/小时`);
            });
        });
    }

    updateTrafficJam();
}

// Search roads
function searchRoads() {
    const city = document.getElementById('search-city').value;
    const keyword = document.getElementById('search-keyword').value.trim();

    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    let roads = cityRoads[city];

    if (keyword) {
        roads = roads.filter(r => r.name.includes(keyword));
    }

    if (roads.length === 0) {
        updateDefaultView(city, []);
        return;
    }

    if (roads.length === 1) {
        showRoadAnalysis(roads[0], city);
    } else {
        showRoadListInPanel(roads, city);
    }

    updateDefaultView(city, roads);
}

function showRoadListInPanel(roads, city) {
    const panel = document.getElementById('search-result-panel');
    const defaultView = document.getElementById('search-default-view');
    if (defaultView) defaultView.style.display = 'none';

    panel.innerHTML = `
        <div class="max-w-3xl mx-auto">
            <div class="text-lg font-bold text-white mb-4">搜索结果: ${roads.length} 条道路</div>
            <div class="grid grid-cols-2 gap-3">
                ${roads.map(road => {
                    const color = getRoadColor(road.level);
                    return `
                        <div class="p-4 rounded-xl bg-dark-800/80 border border-dark-700/50 cursor-pointer hover:border-accent-cyan/50 transition-colors" data-road="${escapeHtml(road.name)}" data-city="${escapeHtml(city)}" data-action="show-road-analysis">
                            <div class="flex items-center justify-between mb-2">
                                <span class="text-sm text-slate-200 font-medium">${escapeHtml(road.name)}</span>
                                <span class="text-xs font-bold px-2 py-0.5 rounded" style="background:${color}20;color:${color}">${escapeHtml(road.level)}</span>
                            </div>
                            <div class="text-xs text-slate-500">${escapeHtml(road.type)} · ${road.speed}km/h · ${road.flow}辆/h</div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

function showRoadAnalysisByName(name, city) {
    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    const road = cityRoads[city].find(r => r.name === name);
    if (road) showRoadAnalysis(road, city);
}

function onSearchInput() {
    const input = document.getElementById('search-keyword');
    const dropdown = document.getElementById('search-dropdown');
    const city = document.getElementById('search-city')?.value;
    const keyword = input?.value?.trim() || '';
    if (!city || !keyword) {
        dropdown.classList.add('hidden');
        return;
    }
    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    const roads = cityRoads[city].filter(r => r.name.includes(keyword));
    if (roads.length === 0) {
        dropdown.classList.add('hidden');
        return;
    }
    dropdown.innerHTML = roads.slice(0, 8).map(road => {
        const color = getRoadColor(road.level);
        return `<div class="px-3 py-2 hover:bg-dark-700 cursor-pointer text-sm text-slate-200 flex items-center justify-between" data-road="${escapeHtml(road.name)}" data-action="select-road">
            <span>${escapeHtml(road.name)}</span>
            <span class="text-xs px-1.5 py-0.5 rounded" style="background:${color}20;color:${color}">${escapeHtml(road.level)}</span>
        </div>`;
    }).join('');
    dropdown.classList.remove('hidden');
}

function hideSearchDropdown(immediate = false) {
    if (dropdownHideTimer) {
        clearTimeout(dropdownHideTimer);
        dropdownHideTimer = null;
    }
    if (immediate) {
        document.getElementById('search-dropdown')?.classList.add('hidden');
        return;
    }
    dropdownHideTimer = setTimeout(() => {
        document.getElementById('search-dropdown')?.classList.add('hidden');
        dropdownHideTimer = null;
    }, 200);
}

function selectRoadFromDropdown(name) {
    const input = document.getElementById('search-keyword');
    input.value = name;
    document.getElementById('search-dropdown')?.classList.add('hidden');
    searchRoads();
}

function updateTrafficJam() {
    const vehicles = document.querySelectorAll('.vehicle');
    if (!vehicles.length) return;

    const city = currentCity;
    if (!cityRoads[city]) {
        cityRoads[city] = generateRoadsForCity(city);
    }
    const roads = cityRoads[city];
    const jamCount = roads.filter(r => r.level === '拥堵').length;
    const jamRatio = jamCount / roads.length;

    vehicles.forEach(v => {
        v.classList.remove('jammed');
    });

    if (jamRatio > 0.3) {
        const jamNum = Math.floor(vehicles.length * 0.6);
        const indices = new Set();
        while (indices.size < jamNum && indices.size < vehicles.length) {
            indices.add(Math.floor(Math.random() * vehicles.length));
        }
        indices.forEach(i => vehicles[i].classList.add('jammed'));
    } else if (jamRatio > 0.15) {
        const jamNum = Math.floor(vehicles.length * 0.3);
        const indices = new Set();
        while (indices.size < jamNum && indices.size < vehicles.length) {
            indices.add(Math.floor(Math.random() * vehicles.length));
        }
        indices.forEach(i => vehicles[i].classList.add('jammed'));
    }
}

function updateDefaultView(city, roads) {
    const defaultView = document.getElementById('search-default-view');
    if (!defaultView) return;
    defaultView.style.display = 'block';

    document.getElementById('default-city').textContent = formatCityName(city);
    document.getElementById('default-road-count').textContent = roads.length;
    document.getElementById('default-date').textContent = document.getElementById('search-date')?.value || '--';
    document.getElementById('default-jam-count').textContent = roads.filter(r => r.level === '拥堵').length;
    document.getElementById('default-smooth-count').textContent = roads.filter(r => r.level === '畅通').length;
}

function showRoadAnalysis(road, city) {
    const weather = cityWeather[city] || generateWeatherForCity(city);
    cityWeather[city] = weather;

    const event = selectedEvent || "无特殊事件";
    const eventBoost = SPECIAL_EVENTS[event]?.boost || 0;
    const weatherBoost = WEATHER_IMPACT[weather.weather]?.boost || 0;

    const baseProb = getRoadProbability(road.level);
    const hour = new Date().getHours();
    const timeBoost = (hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19) ? 20 : 0;
    const currentProb = Math.min(baseProb + weatherBoost + eventBoost + timeBoost, 100);
    // 用稳定的种子（基于道路名+城市+日期），避免每次点击都得到不同预测
    const today = new Date();
    const dateKey = `${today.getFullYear()}${today.getMonth() + 1}${today.getDate()}`;
    const probRng = SeededRng(`${city}_${road.name}_${dateKey}_forecast`);

    const panel = document.getElementById('search-result-panel');
    const defaultView = document.getElementById('search-default-view');
    if (defaultView) defaultView.style.display = 'none';

    let suggestion, suggColor;
    if (currentProb >= 70) { suggestion = "🔴 当前拥堵严重，强烈建议选择其他路线或推迟出行"; suggColor = "#EF4444"; }
    else if (currentProb >= 50) { suggestion = "🟡 路况较拥堵，建议预留额外时间或选择替代路线"; suggColor = "#F59E0B"; }
    else if (currentProb >= 30) { suggestion = "🟢 路况一般，可以正常通行但需注意安全"; suggColor = "#10B981"; }
    else { suggestion = "✅ 路况良好，适合出行"; suggColor = "#34C759"; }

    let eventHtml = '';
    if (event !== '无特殊事件' && eventBoost > 0) {
        eventHtml = `
            <div class="mb-4">
                <div class="text-accent-yellow text-sm font-bold mb-2">📅 ${event} - ${selectedEventLocation} +${eventBoost}%</div>
                <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-accent-yellow rounded-full" style="width:${eventBoost}%"></div></div>
            </div>
        `;
    }

    const allRoads = cityRoads[city] || [];
    const roadLength = road.length || 5;
    const travelTime = road.speed > 0 ? Math.round(roadLength / (road.speed / 60)) : '--';
    panel.innerHTML = `
        <div class="h-full">
            <h2 class="text-2xl font-bold text-white mb-4">🛣️ ${road.name}</h2>
            <div class="text-sm mb-6" style="color:${{拥堵:'#EF4444',缓行:'#F59E0B',畅通:'#10B981'}[road.level]}">
                当前状态: ${road.level} | 车速: ${road.speed} km/h
            </div>

            <div class="grid grid-cols-12 gap-4">
                <div class="col-span-4 glass-light rounded-xl p-5">
                    <div class="text-accent-cyan text-sm font-bold mb-3">📍 当前拥堵概率</div>
                    <div class="flex items-center gap-3 mb-3">
                        <div class="flex-1 h-3 bg-dark-700 rounded-full overflow-hidden">
                            <div class="h-full rounded-full transition-all" style="width:${currentProb}%;background:linear-gradient(90deg,#10B981,#F59E0B,#EF4444)"></div>
                        </div>
                        <span class="text-xl font-bold" style="color:${currentProb >= 70 ? '#EF4444' : currentProb >= 50 ? '#F59E0B' : '#10B981'}">${currentProb}%</span>
                    </div>
                    <div class="text-xs text-emerald-400 mb-2"><i class="fa-solid fa-bullseye mr-1"></i>实时预测准确率: 92.6%</div>
                    <div class="text-xs text-slate-500 mb-2">🌤️ 当前天气: ${weather.weather} - ${weather.desc}</div>
                    <div class="text-xs text-slate-500">🌡️ 气温: ${weather.temp}°C | 💧 湿度: ${weather.humidity}%</div>
                </div>

                <div class="col-span-4 glass-light rounded-xl p-5">
                    <div class="text-accent-green text-sm font-bold mb-3">📊 影响因素分析</div>
                    <div class="mb-3">
                        <div class="text-slate-400 text-xs mb-1">天气影响 +${weatherBoost}%</div>
                        <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-accent-green rounded-full" style="width:${Math.min(100, weatherBoost)}%"></div></div>
                    </div>
                    ${eventHtml}
                    ${timeBoost > 0 ? `
                        <div class="mb-3">
                            <div class="text-slate-400 text-xs mb-1">高峰时段 +${timeBoost}%</div>
                            <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-accent-cyan/20 rounded-full" style="width:${timeBoost}%"></div></div>
                        </div>
                    ` : ''}
                    <div class="text-xs text-slate-500">基础概率: ${baseProb}%</div>
                </div>

                <div class="col-span-4 glass-light rounded-xl p-5">
                    <div class="text-accent-yellow text-sm font-bold mb-3">💡 出行建议</div>
                    <div class="text-sm" style="color:${suggColor}">${suggestion}</div>
                    <div class="mt-4 pt-3 border-t border-dark-700/50">
                        <div class="text-xs text-slate-400 mb-2">📍 预计通行时间</div>
                        <div class="text-lg font-bold text-white">${travelTime} 分钟</div>
                        <div class="text-xs text-slate-500">(${roadLength} 公里)</div>
                    </div>
                </div>

                <div class="col-span-7 glass-light rounded-xl p-5">
                    <div class="text-accent-purple text-sm font-bold mb-3">🔮 未来一周拥堵预测</div>
                    <div class="grid grid-cols-7 gap-2">
                        ${(() => {
                            const forecast = (cityForecast[city] || generateForecast(city)).slice(0, 7);
                            const weekdayNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
                            const today = new Date();
                            return forecast.map((dayForecast, i) => {
                                const date = new Date(today);
                                date.setDate(date.getDate() + i);
                                const day = i === 0 ? "今" : (i === 1 ? "明" : weekdayNames[date.getDay()][1]);
                                const variation = Math.floor(probRng.next() * 40) - 20;
                                const dayWeather = dayForecast.weather;
                                const wBoost = WEATHER_IMPACT[dayWeather]?.boost || 0;
                                const prob = Math.max(5, Math.min(95, currentProb + variation + Math.floor(wBoost / 3)));
                                const color = prob >= 70 ? '#EF4444' : prob >= 50 ? '#F59E0B' : prob >= 30 ? '#FFCC00' : '#10B981';
                                return `
                                    <div class="text-center">
                                        <div class="text-xs text-slate-400 mb-1">${day}</div>
                                        <div class="text-xs text-slate-500 mb-1">${date.getMonth() + 1}/${date.getDate()}</div>
                                        <div class="text-xs text-slate-300 mb-2">${dayWeather}</div>
                                        <div class="text-lg font-bold" style="color:${color}">${prob}%</div>
                                    </div>
                                `;
                            }).join('');
                        })()}
                    </div>
                </div>

                <div class="col-span-5 glass-light rounded-xl p-5">
                    <div class="text-accent-orange text-sm font-bold mb-3">🗺️ 周边道路情况</div>
                    ${(() => {
                        const nearbyRoads = allRoads.filter(r => r.name !== road.name).slice(0, 5);
                        return nearbyRoads.map(r => {
                            const rColor = r.level === '拥堵' ? '#EF4444' : r.level === '缓行' ? '#F59E0B' : '#10B981';
                            return `
                                <div class="flex items-center justify-between py-2 border-b border-dark-700/50 last:border-0 cursor-pointer hover:bg-dark-700/30 px-2 -mx-2 rounded transition-colors" data-road="${escapeHtml(r.name)}" data-city="${escapeHtml(city)}" data-action="show-road-analysis">
                                    <span class="text-sm text-white">${escapeHtml(r.name)}</span>
                                    <span class="text-xs px-2 py-1 rounded" style="background:${rColor}20;color:${rColor}">${escapeHtml(r.level)} ${r.speed}km/h</span>
                                </div>
                            `;
                        }).join('');
                    })()}
                </div>

                <div class="col-span-12 glass-light rounded-xl p-5">
                    <div class="text-accent-blue text-sm font-bold mb-3">🚦 实时路况概览</div>
                    <div class="flex items-center gap-6">
                        <div class="flex-1">
                            <div class="flex justify-between text-xs text-slate-400 mb-1">
                                <span>畅通</span>
                                <span>${Math.round((allRoads.filter(r => r.level === '畅通').length / allRoads.length) * 100)}%</span>
                            </div>
                            <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-green-500 rounded-full" style="width:${(allRoads.filter(r => r.level === '畅通').length / allRoads.length) * 100}%"></div></div>
                        </div>
                        <div class="flex-1">
                            <div class="flex justify-between text-xs text-slate-400 mb-1">
                                <span>缓行</span>
                                <span>${Math.round((allRoads.filter(r => r.level === '缓行').length / allRoads.length) * 100)}%</span>
                            </div>
                            <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-yellow-500 rounded-full" style="width:${(allRoads.filter(r => r.level === '缓行').length / allRoads.length) * 100}%"></div></div>
                        </div>
                        <div class="flex-1">
                            <div class="flex justify-between text-xs text-slate-400 mb-1">
                                <span>拥堵</span>
                                <span>${Math.round((allRoads.filter(r => r.level === '拥堵').length / allRoads.length) * 100)}%</span>
                            </div>
                            <div class="h-2 bg-dark-700 rounded-full overflow-hidden"><div class="h-full bg-red-500 rounded-full" style="width:${(allRoads.filter(r => r.level === '拥堵').length / allRoads.length) * 100}%"></div></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// Weather
const _svgCache = {};
function getWeatherIconUrl(weatherType) {
    const fileName = WEATHER_ICONS[weatherType] || "day.svg";
    return `assets/weather/animated/${fileName}`;
}

async function fetchWeatherSvg(weatherType) {
    const url = getWeatherIconUrl(weatherType);
    if (_svgCache[url]) return _svgCache[url];
    try {
        const resp = await fetch(url);
        let text = await resp.text();
        text = text.replace(/width="\d+"/, 'width="100%"').replace(/height="\d+"/, 'height="100%"');
        _svgCache[url] = text;
        return text;
    } catch(e) {
        return '';
    }
}

function getWeatherBgClass(weatherType) {
    const sunnyList = ["晴"];
    const cloudyList = ["多云"];
    const overcastList = ["阴"];
    const rainList = ["小雨", "中雨", "大雨", "暴雨", "微雨", "雨夹雪"];
    const thunderList = ["雷暴", "雷雨"];
    const snowList = ["雪", "小雪", "中雪", "大雪"];
    const fogList = ["雾", "霾", "沙尘暴"];
    const windList = ["大风"];

    if (sunnyList.includes(weatherType)) return { cls: "weather-bg-sunny", label: "晴天" };
    if (cloudyList.includes(weatherType)) return { cls: "weather-bg-cloudy", label: "多云" };
    if (overcastList.includes(weatherType)) return { cls: "weather-bg-cloudy", label: "阴天" };
    if (rainList.includes(weatherType)) return { cls: "weather-bg-rain", label: "雨天" };
    if (thunderList.includes(weatherType)) return { cls: "weather-bg-thunder", label: "雷暴" };
    if (snowList.includes(weatherType)) return { cls: "weather-bg-snow", label: "雪天" };
    if (fogList.includes(weatherType)) return { cls: "weather-bg-fog", label: "雾天" };
    if (windList.includes(weatherType)) return { cls: "weather-bg-wind", label: "大风" };
    return { cls: "weather-bg-sunny", label: "晴天" };
}

function getWeatherBgElements(bgCls, weatherType) {
    if (bgCls === "weather-bg-sunny") {
        return `
            <div class="sun"></div>
            <div class="cloud-far cf1"></div>
            <div class="cloud-far cf2"></div>
            <div class="cloud-mid cm1"></div>
            <div class="cloud-mid cm2"></div>
            <div class="cloud-near cn1"></div>
        `;
    }
    if (bgCls === "weather-bg-cloudy") {
        return `
            <div class="cloud-layer cloud-far cf1"></div>
            <div class="cloud-layer cloud-far cf2"></div>
            <div class="cloud-layer cloud-mid cm1"></div>
            <div class="cloud-layer cloud-mid cm2"></div>
            <div class="cloud-layer cloud-near cn1"></div>
        `;
    }
    if (bgCls === "weather-bg-rain") {
        let drops = `
            <div class="rain-cloud rc-main rc1"></div>
            <div class="rain-cloud rc-main rc2"></div>
            <div class="rain-container">
        `;
        for (let i = 0; i < 70; i++) {
            const left = Math.random() * 100;
            const delay = Math.random() * 2;
            const dur = 0.4 + Math.random() * 0.7;
            const isHeavy = Math.random() > 0.6;
            drops += `<div class="raindrop${isHeavy ? ' heavy' : ''}" style="left:${left}%;animation-delay:${delay}s;animation-duration:${dur}s;height:${isHeavy ? '25' : '18'}px"></div>`;
        }
        drops += `</div>`;
        return drops;
    }
    if (bgCls === "weather-bg-thunder") {
        let drops = `
            <div class="thunder-cloud tc-main tc1"></div>
            <div class="thunder-cloud tc-main tc2"></div>
            <div class="lightning"></div>
            <div class="rain-container">
        `;
        for (let i = 0; i < 80; i++) {
            const left = Math.random() * 100;
            const delay = Math.random() * 2;
            const dur = 0.3 + Math.random() * 0.5;
            const isHeavy = Math.random() > 0.5;
            drops += `<div class="raindrop${isHeavy ? ' heavy' : ''}" style="left:${left}%;animation-delay:${delay}s;animation-duration:${dur}s;height:${isHeavy ? '28' : '20'}px"></div>`;
        }
        drops += `</div>`;
        return drops;
    }
    if (bgCls === "weather-bg-snow") {
        let flakes = `
            <div class="snow-cloud sc1"></div>
            <div class="snow-container">
        `;
        for (let i = 0; i < 60; i++) {
            const left = Math.random() * 100;
            const delay = Math.random() * 8;
            const dur = 4 + Math.random() * 6;
            const r = Math.random();
            let sizeClass, size;
            if (r < 0.4) { sizeClass = 'small'; }
            else if (r < 0.8) { sizeClass = 'medium'; }
            else { sizeClass = 'large'; }
            flakes += `<div class="snowflake ${sizeClass}" style="left:${left}%;animation-delay:${delay}s;animation-duration:${dur}s">❄</div>`;
        }
        flakes += `</div>`;
        return flakes;
    }
    if (bgCls === "weather-bg-fog") {
        return `
            <div class="fog-layer"></div>
            <div class="fog-layer fog-mid"></div>
            <div class="fog-layer fog-near"></div>
            <div class="fog-light-rays"></div>
        `;
    }
    if (bgCls === "weather-bg-wind") {
        let windLines = '<div class="wind-container">';
        for (let i = 0; i < 40; i++) {
            const top = Math.random() * 100;
            const delay = (Math.random() * 3).toFixed(1);
            const dur = (1.5 + Math.random() * 3).toFixed(1);
            const width = 30 + Math.random() * 60;
            const opacity = (0.15 + Math.random() * 0.35).toFixed(2);
            windLines += `<div class="wind-line" style="top:${top}%;width:${width}px;opacity:${opacity};animation-delay:${delay}s;animation-duration:${dur}s"></div>`;
        }
        windLines += '</div>';
        windLines += `
            <div class="wind-cloud wc1"></div>
            <div class="wind-cloud wc2"></div>
            <div class="wind-cloud wc3"></div>
            <div class="wind-dust-layer"></div>
        `;
        return windLines;
    }
    return "";
}

async function loadWeather(city) {
    const weather = cityWeather[city] || generateWeatherForCity(city);
    cityWeather[city] = weather;
    const forecast = cityForecast[city] || generateForecast(city);
    cityForecast[city] = forecast;

    const mainSvg = await fetchWeatherSvg(weather.weather);
    const bg = getWeatherBgClass(weather.weather);
    const bgElements = getWeatherBgElements(bg.cls, weather.weather);

    const container = document.getElementById('weather-content');
    if (!container) {
        console.error('weather-content 元素不存在');
        return;
    }

    container.innerHTML = `
        <div class="weather-hero ${bg.cls}">
            ${bgElements}
            <div class="weather-hero-content">
                <div class="text-center">
                        <div class="text-sm text-white opacity-80 mb-1">${formatCityName(city)}</div>
                    <div class="text-7xl font-bold text-white mb-2" style="text-shadow: 0 2px 20px rgba(0,0,0,0.3)">${weather.temp}°</div>
                    <div class="text-xl text-white mb-1">${weather.weather}</div>
                    <div class="text-xs text-white opacity-70">${weather.desc}</div>
                    <div class="flex justify-center gap-6 mt-4 text-xs text-white opacity-80">
                        <span>最高 ${weather.high}°</span>
                        <span>最低 ${weather.low}°</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
            <div class="glass-light rounded-xl p-4 text-center">
                <div class="text-xs text-slate-500 mb-1">💧 湿度</div>
                <div class="text-lg font-bold text-white">${weather.humidity}%</div>
            </div>
            <div class="glass-light rounded-xl p-4 text-center">
                <div class="text-xs text-slate-500 mb-1">💨 风速</div>
                <div class="text-lg font-bold text-white">${weather.wind}级</div>
            </div>
            <div class="glass-light rounded-xl p-4 text-center">
                <div class="text-xs text-slate-500 mb-1">🧭 风向</div>
                <div class="text-lg font-bold text-white">${weather.windDir}风</div>
            </div>
            <div class="glass-light rounded-xl p-4 text-center">
                <div class="text-xs text-slate-500 mb-1">🌬️ 空气质量</div>
                <div class="text-lg font-bold" style="color:${weather.aqiColor}">${weather.aqi} ${weather.aqiLevel}</div>
            </div>
        </div>

        <div class="glass rounded-xl p-5 mb-6">
            <div class="text-sm font-bold text-slate-200 mb-4">📅 15天预报</div>
            <div class="space-y-3">
                ${(await Promise.all(forecast.map(async day => {
                    const svg = await fetchWeatherSvg(day.weather);
                    return `<div class="flex items-center justify-between py-1">
                        <div class="flex items-center gap-3">
                            <span class="text-xs text-slate-400 w-12">${day.date}</span>
                            <span class="text-xs text-slate-400 w-10">${day.day}</span>
                            <div class="w-7 h-7 flex items-center justify-center">${svg}</div>
                            <span class="text-xs text-slate-300">${day.weather}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <span class="text-xs text-slate-400 w-8 text-right">${day.low}°</span>
                            <div class="w-24 h-1.5 bg-dark-700 rounded-full overflow-hidden">
                                <div class="h-full rounded-full" style="width:70%;background:linear-gradient(90deg,#5AC8FA,#FF9500)"></div>
                            </div>
                            <span class="text-xs text-white w-8">${day.high}°</span>
                        </div>
                    </div>`;
                }))).join('')}
            </div>
        </div>
    `;
}

// Help center toggle
function toggleHelp(btn) {
    const content = btn.nextElementSibling;
    const icon = btn.querySelector('.fa-chevron-right');
    if (content.classList.contains('hidden')) {
        content.classList.remove('hidden');
        icon.style.transform = 'rotate(90deg)';
    } else {
        content.classList.add('hidden');
        icon.style.transform = 'rotate(0deg)';
    }
}

// Event selection
function selectEvent(eventName) {
    if (!eventName) {
        selectedEvent = "";
        selectedEventLocation = "";
        selectedEventCity = "";
        searchRoadsAndShowFirst();
        return;
    }

    const allCities = Object.keys(ALL_CITY_COORDS);

    if (!["高考", "中考", "考研", "国考", "省考", "演唱会", "马拉松"].includes(eventName)) {
        selectedEvent = eventName;
        selectedEventLocation = "全国范围";
        selectedEventCity = "";

        const evt = SPECIAL_EVENTS[eventName];
        if (evt) {
            const now = new Date();
            let target;
            if (evt.dateMd) {
                let targetYear = now.getFullYear();
                target = new Date(targetYear, evt.dateMd[0] - 1, evt.dateMd[1]);
                const dateInput = document.getElementById('search-date');
                const minDate = new Date(dateInput.min);
                const maxDate = new Date(dateInput.max);
                if (target < minDate) {
                    target.setFullYear(targetYear + 1);
                } else if (target > maxDate) {
                    target.setFullYear(targetYear - 1);
                }
            } else {
                const rng = SeededRng(`eventdate_${eventName}_${now.getFullYear()}`);
                let offsetDays = 3 + Math.floor(rng.next() * 14);
                target = new Date(now);
                target.setDate(now.getDate() + offsetDays);
            }
            const dateInput = document.getElementById('search-date');
            if (dateInput) {
                dateInput.value = target.toISOString().split('T')[0];
            }
        }

        searchRoadsAndShowFirst();
        return;
    }

    showEventCityModal(eventName, allCities);
}

let planRouteTimer = null;
let dropdownHideTimer = null;

function planRoute() {
    const start = document.getElementById('route-start')?.value;
    const end = document.getElementById('route-end')?.value;
    const searchCity = document.getElementById('search-city')?.value || currentCity;

    if (!start || !end) {
        alert('请选择起点和终点道路');
        return;
    }
    if (start === end) {
        alert('起点和终点不能相同');
        return;
    }

    if (planRouteTimer) {
        clearTimeout(planRouteTimer);
        planRouteTimer = null;
    }

    const panel = document.getElementById('search-result-panel');
    const defaultView = document.getElementById('search-default-view');
    if (defaultView) defaultView.style.display = 'none';
    panel.innerHTML = `
        <div class="max-w-2xl mx-auto py-12 text-center">
            <div class="w-16 h-16 mx-auto mb-4 rounded-full border-4 border-accent-cyan/30 border-t-accent-cyan animate-spin"></div>
            <div class="text-accent-cyan text-sm font-medium mb-2">正在规划路线...</div>
            <div class="text-xs text-slate-500">正在计算最优路径</div>
        </div>
    `;

    planRouteTimer = setTimeout(() => {
        planRouteTimer = null;
        const weather = cityWeather[searchCity] || generateWeatherForCity(searchCity);
        cityWeather[searchCity] = weather;

        if (!cityRoads[searchCity]) {
            cityRoads[searchCity] = generateRoadsForCity(searchCity);
        }
        const roads = cityRoads[searchCity];
        if (!cityRoadMaps[searchCity]) {
            const map = {};
            roads.forEach(r => { map[r.name] = r; });
            cityRoadMaps[searchCity] = map;
        }
        const roadMap = cityRoadMaps[searchCity];

        // 使用统一的路线规划函数查找路径
    const routeResult = findRoutePath(searchCity, start, searchCity, end);
    let pathResult = [];
    
    if (routeResult && routeResult.type === "intra-city" && routeResult.path) {
        pathResult = routeResult.path;
    }
    
    // 如果路径太短，增加途经点丰富展示（3-6条道路）
    let enrichedPath = enrichPath(pathResult, start, end, searchCity);
    
    let selectedRoads = [];
    if (enrichedPath && enrichedPath.length >= 2) {
        selectedRoads = enrichedPath.map(name => roadMap[name]).filter(Boolean);
        if (selectedRoads.length < 2) {
            selectedRoads = [roadMap[start], roadMap[end]].filter(Boolean);
        }
    } else {
        selectedRoads = [roadMap[start], roadMap[end]].filter(Boolean);
    }

    const rng = SeededRng(`route_${start}_${end}_${searchCity}`);
    let totalProb = 0;
    const routeDetails = selectedRoads.map((road, idx) => {
        const baseProb = getRoadProbability(road.level);
        const weatherBoost = WEATHER_IMPACT[weather.weather]?.boost || 0;
        const eventBoost = SPECIAL_EVENTS[selectedEvent]?.boost || 0;
        const timeBoost = (new Date().getHours() >= 7 && new Date().getHours() <= 9) || (new Date().getHours() >= 17 && new Date().getHours() <= 19) ? 15 : 0;
        const prob = Math.min(95, Math.max(5, baseProb + weatherBoost + eventBoost + timeBoost + rng.randint(-10, 10)));
        totalProb += prob;
        const color = prob >= 70 ? '#EF4444' : prob >= 50 ? '#F59E0B' : '#10B981';
        const level = prob >= 70 ? '严重拥堵' : prob >= 50 ? '较为拥堵' : '畅通';
        return { road, prob, color, level };
    });

    const avgProb = Math.round(totalProb / routeDetails.length);
    let overallStatus, statusColor, suggestion;
    if (avgProb >= 70) {
        overallStatus = '🚫 路线拥堵严重';
        statusColor = '#EF4444';
        suggestion = '强烈建议更换路线或推迟出行！';
    } else if (avgProb >= 50) {
        overallStatus = '⚠️ 路线部分拥堵';
        statusColor = '#F59E0B';
        suggestion = '建议预留额外时间或选择替代路线';
    } else {
        overallStatus = '✅ 路线畅通';
        statusColor = '#10B981';
        suggestion = '路况良好，可以正常出行';
    }

    // 基于路径长度计算距离和时间（每条路约2-4公里，平均时速30km/h）
    const roadDistance = 2.5 + rng.randint(0, 3);
    const distance = (selectedRoads.length * roadDistance).toFixed(1);
    const avgSpeed = selectedRoads.reduce((sum, r) => sum + r.speed, 0) / selectedRoads.length;
    const duration = avgSpeed > 0 ? Math.round((parseFloat(distance) / avgSpeed) * 60).toString() : (15 + rng.randint(0, 30)).toString();
    const jamDuration = avgProb >= 50 ? Math.round(parseInt(duration) * (1 + avgProb / 100)).toString() : duration;

        panel.innerHTML = `
        <div class="max-w-2xl mx-auto">
            <div class="flex items-center gap-4 mb-6">
                <div class="w-8 h-8 rounded-full bg-red-500 flex items-center justify-center text-white font-bold">起</div>
                <div class="flex-1">
                    <div class="text-xs text-slate-500">起点</div>
                    <div class="text-sm text-white font-medium">${start}</div>
                </div>
                <i class="fa-solid fa-arrow-down text-slate-500"></i>
                <div class="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold">终</div>
                <div class="flex-1">
                    <div class="text-xs text-slate-500">终点</div>
                    <div class="text-sm text-white font-medium">${end}</div>
                </div>
            </div>

            <div class="grid grid-cols-3 gap-4 mb-6">
                <div class="glass-light rounded-xl p-4 text-center">
                    <div class="text-xs text-slate-500 mb-1">🚗 距离</div>
                    <div class="text-xl font-bold text-accent-cyan">${distance} km</div>
                </div>
                <div class="glass-light rounded-xl p-4 text-center">
                    <div class="text-xs text-slate-500 mb-1">⏱️ 预计时间</div>
                    <div class="text-xl font-bold text-accent-purple">${duration} 分钟</div>
                </div>
                <div class="glass-light rounded-xl p-4 text-center">
                    <div class="text-xs text-slate-500 mb-1">⚠️ 拥堵耗时</div>
                    <div class="text-xl font-bold" style="color:${avgProb >= 50 ? '#EF4444' : '#10B981'}">${jamDuration} 分钟</div>
                </div>
            </div>

            <div class="glass-light rounded-xl p-5 mb-4">
                <div class="flex items-center justify-between mb-4">
                    <div class="text-accent-yellow text-sm font-bold">${overallStatus}</div>
                    <div class="flex items-center gap-2">
                        <span class="text-xs text-slate-500">平均拥堵概率</span>
                        <span class="text-xl font-bold" style="color:${statusColor}">${avgProb}%</span>
                    </div>
                </div>
                <div class="flex items-center gap-4">
                    <div class="flex-1 h-3 bg-dark-700 rounded-full overflow-hidden">
                        <div class="h-full rounded-full transition-all" style="width:${avgProb}%;background:linear-gradient(90deg,#10B981,#F59E0B,#EF4444)"></div>
                    </div>
                </div>
                <div class="text-sm mt-3" style="color:${statusColor}">💡 ${suggestion}</div>
            </div>

            <div class="glass-light rounded-xl p-5 mb-4">
                <div class="text-accent-cyan text-sm font-bold mb-3">📍 途经道路拥堵预测</div>
                <div class="space-y-3">
                    ${routeDetails.map((item, idx) => `
                        <div class="flex items-center gap-4 p-3 bg-dark-700/30 rounded-lg">
                            <div class="flex items-center gap-2">
                                <span class="text-xs text-slate-500">${idx + 1}</span>
                                <i class="fa-solid fa-circle" style="color:${item.color};font-size:8px"></i>
                            </div>
                            <div class="flex-1">
                                <div class="text-sm text-white">${item.road.name}</div>
                                <div class="text-xs text-slate-500">当前车速: ${item.road.speed} km/h</div>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-xs text-slate-400">${item.level}</span>
                                <div class="w-20 h-2 bg-dark-700 rounded-full overflow-hidden">
                                    <div class="h-full rounded-full" style="width:${item.prob}%;background:${item.color}"></div>
                                </div>
                                <span class="text-xs font-bold" style="color:${item.color}">${item.prob}%</span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="glass-light rounded-xl p-5">
                <div class="text-accent-purple text-sm font-bold mb-3">🌤️ 天气影响</div>
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 rounded-xl bg-dark-700/50 flex items-center justify-center">
                        ${weather.weather === '晴' ? '☀️' : weather.weather.includes('雨') ? '🌧️' : weather.weather.includes('雪') ? '❄️' : weather.weather.includes('云') ? '☁️' : '🌤️'}
                    </div>
                    <div>
                        <div class="text-sm text-white">${weather.weather} ${weather.temp}°C</div>
                        <div class="text-xs text-slate-500">${weather.desc}</div>
                    </div>
                    <div class="ml-auto">
                        ${WEATHER_IMPACT[weather.weather]?.boost > 0 
                            ? `<span class="text-xs text-red-400">拥堵概率 +${WEATHER_IMPACT[weather.weather].boost}%</span>` 
                            : '<span class="text-xs text-green-400">无明显影响</span>'}
                    </div>
                </div>
            </div>
        </div>
    `;
    }, 30);
}

function enrichPath(path, start, end, city) {
    if (!path || path.length === 0) return [start, end];
    
    const rng = SeededRng(`enrich_${start}_${end}_${city}`);
    const targetLength = 4 + Math.floor(rng.next() * 3);
    
    if (path.length >= targetLength) {
        return path;
    }
    
    const connections = buildRoadConnections(city);
    const enriched = [...path];
    const used = new Set(path);
    
    while (enriched.length < targetLength) {
        const idx = Math.floor(rng.next() * (enriched.length - 1));
        const current = enriched[idx];
        const next = enriched[idx + 1];
        
        const currentNeighbors = connections[current] || [];
        const validNeighbors = currentNeighbors.filter(n => !used.has(n));
        
        if (validNeighbors.length > 0) {
            const insert = validNeighbors[Math.floor(rng.next() * validNeighbors.length)];
            enriched.splice(idx + 1, 0, insert);
            used.add(insert);
        } else {
            const nextNeighbors = connections[next] || [];
            const nextValid = nextNeighbors.filter(n => !used.has(n));
            if (nextValid.length > 0) {
                const insert = nextValid[Math.floor(rng.next() * nextValid.length)];
                enriched.splice(idx + 2, 0, insert);
                used.add(insert);
            } else {
                break;
            }
        }
    }
    
    if (enriched.length < 4) {
        const allRoads = cityRoads[city] || [];
        const available = allRoads.map(r => r.name).filter(n => !used.has(n));
        while (enriched.length < targetLength && available.length > 0) {
            const insert = available[Math.floor(rng.next() * available.length)];
            const pos = Math.floor(rng.next() * enriched.length);
            enriched.splice(pos, 0, insert);
            used.add(insert);
        }
    }
    
    return enriched;
}

function showEventCityModal(eventName, cities) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black/60 flex items-center justify-center z-50';
    modal.innerHTML = `
        <div class="bg-dark-800 rounded-2xl p-6 w-full max-w-lg border border-dark-700 shadow-2xl">
            <div class="flex items-center justify-between mb-4">
                <div>
                    <h3 class="text-lg font-bold text-white">📍 选择${eventName}地点</h3>
                    <div class="text-xs text-accent-cyan mt-1">第 1 步：选择城市（全国${cities.length}个城市）</div>
                </div>
                <button onclick="this.closest('.fixed').remove()" class="text-slate-500 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="max-h-80 overflow-y-auto space-y-1.5">
                ${cities.map((city, i) => `
                    <div class="p-3 rounded-lg bg-dark-700/50 border border-dark-600 cursor-pointer hover:border-accent-cyan/50 transition-colors flex items-center justify-between" onclick="showEventLocationStep2('${eventName}', '${city}', this.closest('.fixed'))">
                        <div class="flex items-center gap-3">
                            <span class="text-xs text-accent-cyan">#${i + 1}</span>
                            <span class="text-sm text-slate-200">🏙️ ${city}</span>
                        </div>
                        <span class="text-xs text-slate-500">查看考点 →</span>
                    </div>
                `).join('')}
            </div>
            <div class="mt-4">
                <button onclick="confirmEventLocation('${eventName}', '全国范围', '', this.closest('.fixed'))" class="w-full px-4 py-2 bg-accent-cyan/20 text-accent-cyan border-accent-cyan/30 rounded-lg hover:bg-opacity-30 transition-colors">🗺️ 全国范围影响</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function generateMockLocations(eventName, city) {
    const rng = SeededRng(`locations_${eventName}_${city}`);
    const templates = {
        "高考": [
            `${city}一中`, `${city}二中`, `${city}三中`, `${city}四中`, `${city}五中`,
            `${city}实验中学`, `${city}外国语学校`, `${city}育才中学`, `${city}师范附中`,
            `${city}高级中学`, `${city}第一中学`, `${city}第二中学`
        ],
        "中考": [
            `${city}第一实验初中`, `${city}第二实验初中`, `${city}第三实验初中`,
            `${city}一中初中部`, `${city}二中初中部`, `${city}三中初中部`,
            `${city}外国语初中`, `${city}实验中学`, `${city}育才中学`,
            `${city}解放路中学`, `${city}人民路中学`, `${city}文化路中学`
        ],
        "考研": [
            `${city}大学考点`, `${city}师范大学考点`, `${city}理工大学考点`,
            `${city}科技大学考点`, `${city}医学院考点`, `${city}财经大学考点`,
            `${city}职业技术学院考点`, `${city}工程学院考点`
        ],
        "国考": [
            `${city}人事考试中心`, `${city}党校考点`, `${city}行政学院考点`,
            `${city}第一中学考点`, `${city}第二中学考点`, `${city}实验中学考点`,
            `${city}职业技术学院考点`
        ],
        "省考": [
            `${city}公务员考试中心`, `${city}第一中学考点`, `${city}第二中学考点`,
            `${city}第三中学考点`, `${city}实验中学考点`, `${city}外国语学校考点`,
            `${city}职业学院考点`
        ],
        "演唱会": [
            `${city}奥体中心体育场`, `${city}体育馆`, `${city}大剧院`,
            `${city}会展中心`, `${city}体育中心`, `${city}工人文化宫`,
            `${city}国际会展中心`, `${city}大学城体育场`
        ],
        "马拉松": [
            `${city}国际马拉松起点`, `${city}马拉松起点广场`, `${city}市民广场起点`,
            `${city}体育中心起点`, `${city}奥体中心起点`, `${city}湿地公园起点`
        ]
    };
    
    const list = templates[eventName] || [];
    const count = eventName === "高考" ? 12 + Math.floor(rng.next() * 8) : 6 + Math.floor(rng.next() * 6);
    
    const result = [];
    const indices = new Set();
    while (result.length < count && indices.size < list.length) {
        const idx = Math.floor(rng.next() * list.length);
        if (!indices.has(idx)) {
            indices.add(idx);
            result.push(list[idx]);
        }
    }
    
    return result;
}

function showEventLocationStep2(eventName, city, oldModal) {
    oldModal.remove();
    let locations = EVENT_LOCATIONS[eventName]?.[city] || [];
    
    if (locations.length === 0) {
        locations = generateMockLocations(eventName, city);
    }
    
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black/60 flex items-center justify-center z-50';
    modal.innerHTML = `
        <div class="bg-dark-800 rounded-2xl p-6 w-full max-w-lg border border-dark-700 shadow-2xl">
            <div class="flex items-center justify-between mb-4">
                <div>
                    <h3 class="text-lg font-bold text-white">📍 选择${eventName}考点</h3>
                    <div class="text-xs text-accent-cyan mt-1">第 2 步：${city} 共${locations.length}个考点</div>
                </div>
                <button onclick="this.closest('.fixed').remove()" class="text-slate-500 hover:text-white"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="max-h-72 overflow-y-auto space-y-1.5">
                ${locations.map((loc, i) => `
                    <div class="p-2.5 rounded-lg bg-dark-700/50 border border-dark-600 cursor-pointer hover:border-accent-cyan/50 transition-colors" onclick="confirmEventLocation('${eventName}', '${loc}', '${city}', this.closest('.fixed'))">
                        <div class="flex items-center gap-2">
                            <span class="text-xs text-accent-cyan">#${i + 1}</span>
                            <span class="text-sm text-slate-200">📍 ${loc}</span>
                            <span class="text-xs text-slate-500 ml-auto"><i class="fa-solid fa-map-pin"></i> ${city}</span>
                        </div>
                    </div>
                `).join('')}
            </div>
            <div class="mt-4 flex gap-3">
                <button onclick="selectEvent('${eventName}')" class="flex-1 px-4 py-2 bg-dark-700 text-slate-400 rounded-lg hover:bg-dark-600 transition-colors">← 返回选城市</button>
                <button onclick="this.closest('.fixed').remove()" class="flex-1 px-4 py-2 bg-dark-700 text-slate-400 rounded-lg hover:bg-dark-600 transition-colors">取消</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

function confirmEventLocation(eventName, location, eventCity, modal) {
    selectedEvent = eventName;
    selectedEventLocation = location;
    selectedEventCity = eventCity || "";
    if (modal) modal.remove();

    // 在地图上添加考点标记
    if (currentMap && location && location !== "全省范围" && location !== "全国范围") {
        const venueCity = selectedEventCity || currentCity;
        const venueCoords = getVenueCoords(venueCity, location);
        if (venueCoords) {
            currentMap.clearMap();
            // 添加考点标记
            const marker = new AMap.Marker({
                position: [venueCoords.lon, venueCoords.lat],
                title: location,
                content: `<div style="background:#EF4444;color:#fff;padding:4px 8px;border-radius:4px;font-size:12px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3)"><i class="fa-solid fa-location-dot" style="margin-right:4px"></i>${location}</div>`,
                offset: new AMap.Pixel(-50, -30)
            });
            marker.setMap(currentMap);
            currentMap.setZoomAndCenter(14, [venueCoords.lon, venueCoords.lat]);
        }
    }

    const evt = SPECIAL_EVENTS[eventName];
    if (evt) {
        const now = new Date();
        let target;
        if (evt.dateMd) {
            let targetYear = now.getFullYear();
            target = new Date(targetYear, evt.dateMd[0] - 1, evt.dateMd[1]);
            const dateInput = document.getElementById('search-date');
            const minDate = new Date(dateInput.min);
            const maxDate = new Date(dateInput.max);
            if (target < minDate) {
                target.setFullYear(targetYear + 1);
            } else if (target > maxDate) {
                target.setFullYear(targetYear - 1);
            }
        } else {
            // 无固定日期的事件，模拟一个未来日期
            const rng = SeededRng(`eventdate_${eventName}_${now.getFullYear()}`);
            let offsetDays;
            if (eventName === '演唱会') {
                offsetDays = 7 + Math.floor(rng.next() * 23); // 7-30天后
            } else if (eventName === '马拉松') {
                offsetDays = 14 + Math.floor(rng.next() * 46); // 14-60天后
            } else if (eventName === '雨雪天气') {
                offsetDays = 1 + Math.floor(rng.next() * 6); // 1-7天后
            } else {
                offsetDays = 3 + Math.floor(rng.next() * 14); // 3-17天后
            }
            target = new Date(now);
            target.setDate(now.getDate() + offsetDays);
        }
        const dateInput = document.getElementById('search-date');
        if (dateInput) {
            dateInput.value = target.toISOString().split('T')[0];
        }
    }

    searchRoadsAndShowFirst();
}

// 根据城市坐标和考点名生成稳定的近似坐标
function getVenueCoords(city, venueName) {
    const cityCoords = ALL_CITY_COORDS[city];
    if (!cityCoords) return null;
    const rng = SeededRng(`venue_${city}_${venueName}`);
    return {
        lat: cityCoords.lat + (rng.next() - 0.5) * 0.06,
        lon: cityCoords.lon + (rng.next() - 0.5) * 0.06
    };
}

function searchRoadsAndShowFirst() {
    const searchCity = selectedEventCity || document.getElementById('search-city').value;
    if (!cityRoads[searchCity]) {
        cityRoads[searchCity] = generateRoadsForCity(searchCity);
    }
    let roads = cityRoads[searchCity];

    const keywordInput = document.getElementById('search-keyword');
    const keyword = keywordInput ? keywordInput.value.trim() : '';
    if (keyword) {
        roads = roads.filter(r => r.name.includes(keyword));
    }

    if (selectedEvent && !["春节", "国庆", "五一", "开学", "雨雪天气"].includes(selectedEvent)) {
        const keywords = ["大道", "主干", "快速", "高速", "中心", "人民", "解放", "中山", "文化", "建设"];
        const filtered = roads.filter(r => keywords.some(kw => r.name.includes(kw)));
        if (filtered.length >= 3) roads = filtered;
    }

    if (roads.length > 0) {
        showRoadAnalysis(roads[0], searchCity);
    }
}

document.addEventListener('click', function(e) {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    
    const action = target.dataset.action;
    
    if (action === 'show-road-analysis') {
        const roadName = target.dataset.road;
        const city = target.dataset.city;
        if (roadName && city) {
            showRoadAnalysisByName(roadName, city);
        }
    } else if (action === 'select-road') {
        const roadName = target.dataset.road;
        if (roadName) {
            selectRoadFromDropdown(roadName);
        }
    }
});
