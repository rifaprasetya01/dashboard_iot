// DOM Elements
const btnConnect = document.getElementById('btnConnect');
const btnSimulate = document.getElementById('btnSimulate');
const btnCalibrate = document.getElementById('btnCalibrate');
const connectionStatus = document.getElementById('connectionStatus');
const connectionText = document.getElementById('connectionText');

// BLE Modal Elements
const bleModal = document.getElementById('bleModal');
const btnCancelBLE = document.getElementById('btnCancelBLE');
const btnSubmitBLE = document.getElementById('btnSubmitBLE');
const inputBleName = document.getElementById('bleName');
const inputBleUUID = document.getElementById('bleServiceUUID');

// Sim Modal Elements
const simModal = document.getElementById('simModal');
const btnCancelSim = document.getElementById('btnCancelSim');
const btnSubmitSim = document.getElementById('btnSubmitSim');
const inputSimBpm = document.getElementById('simBpm');
const inputSimPace = document.getElementById('simPace');
const inputSimPosture = document.getElementById('simPosture');

// Repetition Elements
const paceTextEl = document.getElementById('paceText');

const countElements = {
    pushup: document.getElementById('count-pushup'),
    squat: document.getElementById('count-squat'),
    jump: document.getElementById('count-jump'),
    situp: document.getElementById('count-situp')
};
const boxElements = {
    pushup: document.getElementById('box-pushup'),
    squat: document.getElementById('box-squat'),
    jump: document.getElementById('box-jump'),
    situp: document.getElementById('box-situp')
};

let activeExercise = 'pushup';

Object.keys(boxElements).forEach(key => {
    boxElements[key].addEventListener('click', () => {
        // remove active class from all
        Object.values(boxElements).forEach(el => el.classList.remove('active'));
        activeExercise = key;
        boxElements[activeExercise].classList.add('active');
    });
});
const postureCard = document.getElementById('postureCard');
const postureText = document.getElementById('postureText');
const pitchValEl = document.getElementById('pitchVal');
const postureScoreEl = document.getElementById('postureScore');
const progressCircle = document.querySelector('.progress-ring__circle');
const circleCircumference = 314;

const bpmValueEl = document.getElementById('bpmValue');
const hrZoneDisplay = document.getElementById('hrZoneDisplay');
const calValueEl = document.getElementById('calValue');
const sessionTimeEl = document.getElementById('sessionTime');

// Chart Setup
const ctx = document.getElementById('ecgChart').getContext('2d');
const ecgDataLimit = 100;
let ecgChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: Array(ecgDataLimit).fill(''),
        datasets: [{
            label: 'ECG Signal',
            data: Array(ecgDataLimit).fill(0),
            borderColor: '#D4AF37', /* Gold */
            borderWidth: 1.5,
            pointRadius: 0,
            tension: 0.4,
            fill: false
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
            x: { display: false },
            y: { 
                display: true, 
                grid: { color: 'rgba(255,255,255,0.03)' },
                ticks: { color: '#888888', font: { family: 'Inter' } },
                suggestedMin: 1000,
                suggestedMax: 3000
            }
        },
        plugins: { legend: { display: false } }
    }
});

// State & Variables
let isRunning = false;
let sessionStartTime = null;
let timerInterval = null;
let totalSessionSeconds = 0;

let bpmSum = 0;
let bpmCount = 0;

// Calibration Variables
let isCalibrating = false;
let calibrationFrames = 0;
let pitchSum = 0;
let idealPitchOffset = 0;

btnCalibrate.addEventListener('click', () => {
    isCalibrating = true;
    calibrationFrames = 0;
    pitchSum = 0;
    btnCalibrate.innerText = "Mengukur...";
    btnCalibrate.style.opacity = "0.7";
});

// User Profile Elements
const inputAge = document.getElementById('inputAge');
const inputWeight = document.getElementById('inputWeight');
const inputGender = document.getElementById('inputGender');

// User Profile (for Calorie calculation - Keytel's Formula approximation)
let userAge = parseInt(inputAge.value) || 25;
let userWeight = parseInt(inputWeight.value) || 70; // kg
let userGender = parseInt(inputGender.value) || 1; // 1 for male, 0 for female
let hrMax = 220 - userAge;

// Listen for profile changes
function updateProfile() {
    userAge = parseInt(inputAge.value) || 25;
    userWeight = parseInt(inputWeight.value) || 70;
    userGender = parseInt(inputGender.value) || 1;
    hrMax = 220 - userAge;
}

inputAge.addEventListener('input', updateProfile);
inputWeight.addEventListener('input', updateProfile);
inputGender.addEventListener('change', updateProfile);

// --- ALGORITHMS & SIGNAL PROCESSING ---

// 1. Advanced Filter for ECG (Baseline Wander Removal + Moving Average)
class MovingAverage {
    constructor(windowSize = 8, alpha = 0.05) {
        this.windowSize = windowSize;
        this.buffer = [];
        this.sum = 0;
        // EMA factor for Baseline Wander (Low frequency noise from breathing/movement)
        this.baseline = null; 
        this.alpha = alpha;
    }
    
    next(val) {
        // Stage 1: High-pass filter approximation (Remove DC offset / Baseline wander)
        if (this.baseline === null) this.baseline = val;
        this.baseline = (this.alpha * val) + ((1 - this.alpha) * this.baseline);
        const dcRemoved = val - this.baseline;

        // Stage 2: Low-pass filter (Moving Average for high-frequency noise)
        this.buffer.push(dcRemoved);
        this.sum += dcRemoved;
        if (this.buffer.length > this.windowSize) {
            this.sum -= this.buffer.shift();
        }
        
        // Return smoothed signal, shifted to a positive baseline for charting
        return (this.sum / this.buffer.length) + 2000;
    }
}
const ecgFilter = new MovingAverage(8, 0.05);

// 2. Heart Rate (BPM) Calculator
let lastPeakTime = 0;
let isPeak = false;
let currentBpm = 0;
let caloriesBurned = 0;
// Dynamic Thresholding for BPM peak detection
let ecgMax = 0;
let ecgMin = 4095;
let thresholdBPM = 2000; 

function processECG(rawValue) {
    const smoothed = ecgFilter.next(rawValue);
    
    // Update chart
    const dataArr = ecgChart.data.datasets[0].data;
    dataArr.push(smoothed);
    dataArr.shift();
    ecgChart.update();

    // Adaptive Thresholding for R-Peak detection
    if (smoothed > ecgMax) ecgMax = smoothed;
    if (smoothed < ecgMin) ecgMin = smoothed;
    thresholdBPM = ecgMin + (ecgMax - ecgMin) * 0.75; // 75% of amplitude

    // Decay max/min to adapt to changing signal baseline
    ecgMax -= 1;
    ecgMin += 1;

    const now = Date.now();
    
    // Peak Detection
    if (smoothed > thresholdBPM && !isPeak) {
        isPeak = true;
        if (lastPeakTime > 0 && !simInterval) { // Bypass filter during simulation so it instantly updates
            const rrInterval = now - lastPeakTime;
            if (rrInterval > 300 && rrInterval < 2000) { // Filter unrealistic intervals (30-200 BPM)
                let instantBpm = Math.round(60000 / rrInterval);
                
                // DATA SPIKES FILTER (Debouncing)
                // Jika lonjakan > 25 BPM dibanding detak sebelumnya, redam agar tidak merusak rata-rata
                if (currentBpm > 0 && Math.abs(instantBpm - currentBpm) > 25) {
                    instantBpm = currentBpm + (Math.sign(instantBpm - currentBpm) * 5); // Penyesuaian bertahap maksimal 5 BPM
                }

                // Simple low pass filter on BPM
                currentBpm = Math.round((currentBpm * 0.7) + (instantBpm * 0.3));
                if(currentBpm < 40) currentBpm = 40; // minimum realistic
                bpmSum += currentBpm;
                bpmCount++;
                updateHRUI();
            }
        }
        lastPeakTime = now;
    } else if (smoothed < thresholdBPM * 0.9) {
        isPeak = false;
    }
}

function updateHRUI() {
    bpmValueEl.innerText = currentBpm;
    
    // Update HR Zone
    const percentMax = (currentBpm / hrMax) * 100;
    let zone = "Resting";
    if (percentMax >= 90) zone = "Peak";
    else if (percentMax >= 80) zone = "Training";
    else if (percentMax >= 70) zone = "Cardio";
    else if (percentMax >= 60) zone = "Fat Burn";
    else if (percentMax >= 50) zone = "Warm-up";
    hrZoneDisplay.innerText = zone;

    // Calculate Calories (Keytel's Formula approximation for per-second tick)
    // Calories (kcal/min) = (-55.0969 + (0.6309 x HR) + (0.1988 x Weight) + (0.2017 x Age)) / 4.184
    if(currentBpm > 60) {
        const kcalPerMin = (-55.0969 + (0.6309 * currentBpm) + (0.1988 * userWeight) + (0.2017 * userAge)) / 4.184;
        caloriesBurned += Math.max(0, kcalPerMin / 60); // add per second portion
        calValueEl.innerText = caloriesBurned.toFixed(1);
    }
}

// 3. Repetition Counter (Time-Constrained Thresholding Algorithm)
class RepCounter {
    constructor(upper, lower, minHoldTimeMs = 200, minRepTimeMs = 800) {
        this.upper = upper;
        this.lower = lower;
        this.minHoldTimeMs = minHoldTimeMs; // Minimum time signal must stay above threshold (Noise rejection)
        this.minRepTimeMs = minRepTimeMs;   // Minimum time between valid reps (Debounce)
        
        this.state = 0; // 0: resting, 1: holding above upper threshold
        this.reps = 0;
        this.stateChangeTime = 0;
        this.lastRepTime = 0;
    }
    
    process(ax) {
        const now = Date.now();
        
        if (this.state === 0 && ax > this.upper) {
            // Crossing upper threshold, start timing the 'hold' phase
            this.state = 1;
            this.stateChangeTime = now;
        } else if (this.state === 1 && ax < this.lower) {
            // Crossing back down, evaluate if it was a valid human movement
            const holdDuration = now - this.stateChangeTime;
            const timeSinceLastRep = now - this.lastRepTime;
            
            this.state = 0; // Reset state for next cycle
            
            // Validating motion:
            // 1. Not an instant spike (holdDuration >= minHoldTime)
            // 2. Not unnaturally fast repetition (timeSinceLastRep >= minRepTime)
            if (holdDuration >= this.minHoldTimeMs && timeSinceLastRep >= this.minRepTimeMs) {
                this.reps++;
                this.lastRepTime = now;
                return true;
            }
        }
        return false;
    }
}
// Assuming 1g = 16384 (GY-85). Thresholding vertical acceleration with time constraints
const repCounter = new RepCounter(18000, 14000, 200, 800); 
let counts = { pushup: 0, squat: 0, jump: 0, situp: 0 };

// 4. Posture Detection
let badPostureFrames = 0;
let totalPostureFrames = 0;
let goodPostureFrames = 0;
let isWarningActive = false;

function processIMU(ax, ay, az) {
    const rawPitch = Math.atan2(ay, Math.sqrt(ax*ax + az*az)) * (180 / Math.PI);
    
    // Fitur Kalibrasi Awal
    if (isCalibrating) {
        pitchSum += rawPitch;
        calibrationFrames++;
        if (calibrationFrames >= 60) { // Mengambil sampel diam selama ~3 detik (60 frame di 20Hz)
            idealPitchOffset = pitchSum / 60;
            isCalibrating = false;
            btnCalibrate.innerText = "Kalibrasi";
            btnCalibrate.style.opacity = "1";
            alert(`Kalibrasi Selesai! Posisi tubuh ini sekarang diatur sebagai 0° ideal.`);
        }
        return; // Jangan memproses gerakan / postur selama kalibrasi berlangsung
    }

    // 1. Check Reps (using dominant axis, e.g. AX for a pushup or squat depending on sensor mount)
    if (repCounter.process(ax)) {
        counts[activeExercise]++;
        countElements[activeExercise].innerText = counts[activeExercise];
        
        // Update pace
        const totalReps = Object.values(counts).reduce((a, b) => a + b, 0);
        if (totalSessionSeconds > 0 && totalReps > 0) {
            const pace = totalSessionSeconds / totalReps;
            paceTextEl.innerText = `Pace Aktif: ${pace.toFixed(1)}s / rep`;
        }
    }

    // 2. Posture Calculation (Adjusted with calibration offset)
    const pitch = rawPitch - idealPitchOffset;
    pitchValEl.innerText = pitch.toFixed(1);

    totalPostureFrames++;
    
    // Check if posture is bad (e.g., pitch > 30 or < -30)
    if (pitch > 30 || pitch < -30) {
        badPostureFrames++;
        goodPostureFrames = 0;
    } else {
        goodPostureFrames++;
        badPostureFrames = 0;
    }

    // Update Radial Progress Countdown
    // Countdown animates as badPostureFrames approaches 100 (5 detik)
    const fillPercent = Math.min(badPostureFrames / 100, 1.0);
    const dashOffset = circleCircumference - (fillPercent * circleCircumference);
    if(progressCircle) progressCircle.style.strokeDashoffset = dashOffset;

    // Timer logic: if bad posture sustains for ~5 seconds
    // Assuming IMU data comes at roughly 20Hz (20 frames/sec), 5 sec = 100 frames
    if (badPostureFrames > 100) {
        if (!isWarningActive) {
            postureCard.classList.add('warning');
            postureText.innerText = "PERINGATAN!";
            isWarningActive = true;
        }
    } else if (goodPostureFrames > 20) { // 1 sec good posture resets warning
        if (isWarningActive) {
            postureCard.classList.remove('warning');
            postureText.innerText = "IDEAL";
            isWarningActive = false;
        }
    }

    // Update Score
    const score = Math.max(0, 100 - ((totalPostureFrames > 0 ? (badPostureFrames / totalPostureFrames) : 0) * 100));
    // Reset frame counters occasionally to prevent overflow but keep ratio
    if(totalPostureFrames > 1000) { totalPostureFrames = 100; badPostureFrames = Math.round(100*(1-(score/100))); }
    postureScoreEl.innerText = Math.round(score);
}


// --- MAIN EVENT LOOP & TIMER ---
function startSession() {
    if (isRunning) return;
    isRunning = true;
    btnEndSession.style.display = 'inline-block';
    sessionStartTime = Date.now();
    timerInterval = setInterval(() => {
        totalSessionSeconds++;
        const hrs = Math.floor(totalSessionSeconds / 3600).toString().padStart(2, '0');
        const mins = Math.floor((totalSessionSeconds % 3600) / 60).toString().padStart(2, '0');
        const secs = (totalSessionSeconds % 60).toString().padStart(2, '0');
        sessionTimeEl.innerText = `${hrs}:${mins}:${secs}`;
    }, 1000);
}

// --- MOCK DATA GENERATOR (SIMULATION) ---
let simInterval = null;
let simTime = 0;
let simEcgTimer = 0;

let simBpmTarget = 75;
let simPaceMultiplier = 2;
let simPostureState = 'random';

btnSimulate.addEventListener('click', () => {
    if (simInterval) {
        // Stop Simulation
        clearInterval(simInterval);
        simInterval = null;
        btnSimulate.innerText = "Simulasi";
        connectionStatus.className = 'status-dot disconnected';
        connectionText.innerText = "Terputus (Sim Off)";
        return;
    }
    
    // Open Modal
    simModal.style.display = 'flex';
});

btnCancelSim.addEventListener('click', () => {
    simModal.style.display = 'none';
});

btnSubmitSim.addEventListener('click', () => {
    simBpmTarget = parseInt(inputSimBpm.value) || 75;
    simPaceMultiplier = parseFloat(inputSimPace.value) || 2;
    simPostureState = inputSimPosture.value;

    simModal.style.display = 'none';

    btnSimulate.innerText = "Stop Simulasi";
    connectionStatus.className = 'status-dot connected';
    connectionText.innerText = "Mode Simulasi Aktif";
    startSession();

    const ecgTargetInterval = 60 / simBpmTarget;

    // Simulate incoming data at ~20Hz
    simInterval = setInterval(() => {
        simTime += 0.05; // 50ms steps

        // 1. Simulate ADC_RAW (ECG)
        simEcgTimer += 0.05;
        let ecgVal = 2000 + (Math.random() * 100 - 50);
        if (simEcgTimer >= ecgTargetInterval) {
            ecgVal += 1000; // QRS peak
            simEcgTimer = 0; // Reset timer
            
            // Bypass filter lambat, langsung paksa update BPM di simulasi
            currentBpm = simBpmTarget;
            bpmSum += currentBpm;
            bpmCount++;
            updateHRUI();
        }
        processECG(ecgVal);

        // 2. Simulate IMU
        let ax = 16384 + Math.sin(simTime * simPaceMultiplier) * 5000;
        
        let ay = 0; // Ideal pitch = 0
        if (simPostureState === 'bad') {
            ay = 20000;
        } else if (simPostureState === 'random') {
            if (simTime % 25 > 15 && simTime % 25 < 21) {
                ay = 20000;
            } else {
                ay = Math.random() * 1000;
            }
        } else { // ideal
            ay = Math.random() * 1000;
        }
        
        let az = 16384; 

        processIMU(ax, ay, az);

    }, 50);
});

// --- BLUETOOTH LOW ENERGY (WEB BLE API) ---
// *Note: Real hardware needs proper UUIDs. These are standard custom UUID placeholders*
const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHARACTERISTIC_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
let bleDevice = null;

btnConnect.addEventListener('click', () => {
    bleModal.style.display = 'flex';
});

btnCancelBLE.addEventListener('click', () => {
    bleModal.style.display = 'none';
});

btnSubmitBLE.addEventListener('click', async () => {
    const namePrefix = inputBleName.value.trim() || 'SportTracker';
    const customUUID = inputBleUUID.value.trim();
    const serviceUUIDToUse = customUUID ? customUUID : SERVICE_UUID;

    bleModal.style.display = 'none';

    try {
        console.log(`Requesting Bluetooth Device with name: ${namePrefix}...`);
        
        // Timeout logic for requestDevice is handled by browser UI mostly, but we can set UI states
        connectionText.innerText = "Mencari Perangkat...";
        btnConnect.innerText = "Mencari...";

        bleDevice = await navigator.bluetooth.requestDevice({
            filters: [{ namePrefix: namePrefix }],
            optionalServices: [serviceUUIDToUse]
        });

        console.log('Connecting to GATT Server...');
        connectionText.innerText = "Menghubungkan GATT...";
        bleDevice.addEventListener('gattserverdisconnected', onDisconnected);
        const server = await bleDevice.gatt.connect();

        console.log('Getting Service...');
        const service = await server.getPrimaryService(serviceUUIDToUse);

        console.log('Getting Characteristic...');
        const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

        console.log('Starting Notifications...');
        await characteristic.startNotifications();
        characteristic.addEventListener('characteristicvaluechanged', handleBLEData);
        
        connectionStatus.className = 'status-dot connected';
        connectionText.innerText = "Terhubung (BLE)";
        btnConnect.innerText = "Connected";
        startSession();

    } catch(error) {
        console.error('BLE Connection Failed!', error);
        alert('Koneksi BLE gagal atau dibatalkan. Pastikan Bluetooth aktif dan perangkat tersedia.');
        connectionStatus.className = 'status-dot disconnected';
        connectionText.innerText = "Terputus";
        btnConnect.innerText = "Connect BLE";
    }
});

function onDisconnected() {
    console.warn("BLE Disconnected abruptly!");
    connectionStatus.className = 'status-dot disconnected';
    connectionText.innerText = "Koneksi Terputus";
    
    if (isRunning) {
        // Hentikan timer tanpa mereset data repetisi
        isRunning = false;
        clearInterval(timerInterval);
        
        // Auto-Reconnect Logic selama 10 detik (5 percobaan @ 2 detik)
        let attempts = 0;
        const maxAttempts = 5;
        
        const reconnectInterval = setInterval(async () => {
            attempts++;
            connectionText.innerText = `Menyambung Ulang (${attempts}/${maxAttempts})...`;
            
            try {
                if (bleDevice && bleDevice.gatt && !bleDevice.gatt.connected) {
                    await bleDevice.gatt.connect();
                    
                    const service = await bleDevice.gatt.getPrimaryService(SERVICE_UUID);
                    const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);
                    await characteristic.startNotifications();
                    characteristic.addEventListener('characteristicvaluechanged', handleBLEData);
                    
                    clearInterval(reconnectInterval);
                    connectionStatus.className = 'status-dot connected';
                    connectionText.innerText = "Terhubung (BLE)";
                    btnConnect.innerText = "Connected";
                    
                    // Lanjutkan sesi tanpa menghapus data sebelumnya
                    startSession();
                }
            } catch (err) {
                console.warn(`Reconnect attempt ${attempts} failed`);
                if (attempts >= maxAttempts) {
                    clearInterval(reconnectInterval);
                    connectionText.innerText = "Gagal Menyambung";
                    alert('Gagal menyambung ulang otomatis. Silakan simpan data Anda dengan menekan "Akhiri Sesi" atau hubungkan secara manual.');
                }
            }
        }, 2000);
        
    } else {
        btnConnect.innerText = "Connect BLE";
        alert('Perangkat BLE terputus.');
    }
}

const decoder = new TextDecoder('utf-8');
let dataBuffer = "";

function handleBLEData(event) {
    // Read raw bytes and convert to string
    const chunk = decoder.decode(event.target.value);
    dataBuffer += chunk;
    
    // Process full lines (newline terminated)
    let newlineIdx;
    while ((newlineIdx = dataBuffer.indexOf('\n')) !== -1) {
        let line = dataBuffer.substring(0, newlineIdx).trim();
        dataBuffer = dataBuffer.substring(newlineIdx + 1);
        
        parseDataString(line);
    }
}

// --- BACKEND INTEGRATION (REST API via Fetch) ---
const btnEndSession = document.getElementById('btnEndSession');
const btnFetchHistory = document.getElementById('btnFetchHistory');
const historyTableBody = document.getElementById('historyTableBody');

btnEndSession.addEventListener('click', async () => {
    if (!isRunning) return;
    
    // Stop Session
    isRunning = false;
    clearInterval(timerInterval);
    if(simInterval) { clearInterval(simInterval); simInterval = null; }
    
    // Calculate final metrics
    const finalPostureScore = Math.round(Math.max(0, 100 - ((totalPostureFrames > 0 ? (badPostureFrames / totalPostureFrames) : 0) * 100)));
    const finalAvgBpm = bpmCount > 0 ? Math.round(bpmSum / bpmCount) : 0;
    const finalCalories = parseFloat(caloriesBurned.toFixed(1));

    // Send to Backend
    try {
        const response = await fetch('http://localhost:3000/api/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                pushup: counts.pushup,
                squat: counts.squat,
                jump_rope: counts.jump,
                situp: counts.situp,
                posture_score: finalPostureScore,
                avg_bpm: finalAvgBpm,
                calories: finalCalories
            })
        });
        
        if(response.ok) {
            alert('Sesi olahraga berhasil disimpan!');
            fetchHistory();
        } else {
            alert('Gagal menyimpan sesi.');
        }
    } catch(err) {
        console.error('API Error:', err);
        alert('Koneksi ke server backend gagal. Pastikan Node.js berjalan.');
    }

    // Reset UI & variables
    resetSession();
});

btnFetchHistory.addEventListener('click', fetchHistory);

async function fetchHistory() {
    try {
        const response = await fetch('http://localhost:3000/api/sessions');
        if(!response.ok) throw new Error('Network response was not ok');
        
        const result = await response.json();
        const data = result.data;
        
        historyTableBody.innerHTML = '';
        if(data.length === 0) {
            historyTableBody.innerHTML = '<tr><td colspan="8" style="padding: 10px; text-align: center; color: var(--text-muted);">Belum ada riwayat.</td></tr>';
            return;
        }

        data.forEach(row => {
            const dateStr = new Date(row.created_at).toLocaleString('id-ID');
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="padding: 10px;">${dateStr}</td>
                <td style="padding: 10px; text-align: center; color: #FFFFFF; font-weight: 600;">${row.pushup}</td>
                <td style="padding: 10px; text-align: center; color: #FFFFFF; font-weight: 600;">${row.squat}</td>
                <td style="padding: 10px; text-align: center; color: #FFFFFF; font-weight: 600;">${row.jump_rope}</td>
                <td style="padding: 10px; text-align: center; color: #FFFFFF; font-weight: 600;">${row.situp}</td>
                <td style="padding: 10px; color: ${row.posture_score >= 80 ? '#A0A0A0' : '#D4AF37'};">${row.posture_score}%</td>
                <td style="padding: 10px; color: #FFFFFF;">${row.avg_bpm}</td>
                <td style="padding: 10px; color: #D4AF37;">${row.calories}</td>
            `;
            tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
            historyTableBody.appendChild(tr);
        });
    } catch(err) {
        console.error('Fetch History Error:', err);
        historyTableBody.innerHTML = '<tr><td colspan="5" style="padding: 10px; text-align: center; color: #C82A2A;">Gagal mengambil data dari server. Pastikan backend menyala.</td></tr>';
    }
}

function resetSession() {
    btnEndSession.style.display = 'none';
    btnSimulate.innerText = "Simulasi";
    btnConnect.innerText = "Connect BLE";
    connectionStatus.className = 'status-dot disconnected';
    connectionText.innerText = "Terputus";
    
    // reset vars
    totalSessionSeconds = 0; sessionTimeEl.innerText = "00:00:00";
    bpmSum = 0; bpmCount = 0; currentBpm = 0; updateHRUI();
    caloriesBurned = 0; calValueEl.innerText = "0.0";
    
    // reset reps
    repCounter.reps = 0; repCounter.state = 0; 
    counts = { pushup: 0, squat: 0, jump: 0, situp: 0 };
    Object.keys(countElements).forEach(k => countElements[k].innerText = "0");
    paceTextEl.innerText = "Pace Aktif: 0.0s / rep";

    totalPostureFrames = 0; badPostureFrames = 0; goodPostureFrames = 0; postureScoreEl.innerText = "100";
    postureCard.classList.remove('warning'); postureText.innerText = "IDEAL"; pitchValEl.innerText = "0.0";
    if(progressCircle) progressCircle.style.strokeDashoffset = circleCircumference;
    
    // clear chart
    ecgChart.data.datasets[0].data.fill(0);
    ecgChart.update();
}

// Auto-fetch on load
window.addEventListener('load', fetchHistory);

// Data format examples:
// "ADC_RAW: 2154"
// "AX: 16500 AY: -200 AZ: 16300 | GX: 10 GY: 5 GZ: -2"
function parseDataString(str) {
    if (str.startsWith("ADC_RAW:")) {
        const val = parseInt(str.split(":")[1].trim());
        if (!isNaN(val)) processECG(val);
    } 
    else if (str.includes("AX:") && str.includes("AY:") && str.includes("AZ:")) {
        // Menggunakan Regex agar kuat terhadap spasi ekstra/format tidak konsisten dari mikrokontroler
        const axMatch = str.match(/AX:\s*(-?\d+)/);
        const ayMatch = str.match(/AY:\s*(-?\d+)/);
        const azMatch = str.match(/AZ:\s*(-?\d+)/);
        
        if (axMatch && ayMatch && azMatch) {
            const ax = parseInt(axMatch[1]);
            const ay = parseInt(ayMatch[1]);
            const az = parseInt(azMatch[1]);
            
            if (!isNaN(ax) && !isNaN(ay) && !isNaN(az)) {
                processIMU(ax, ay, az);
            }
        }
    }
}
