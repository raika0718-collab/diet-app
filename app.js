let TARGET_CAL = 2200;
let T_P = 150;
let T_F = 60;
let T_C = 265;
let BUDGET_WEEK = 10000;
let BASE_RICE_GO = 1.5;

let chartInstance = null;
let logs = [];
let customFoods = [];
let currentFoodDB = [];
let geminiApiKey = localStorage.getItem('diet_budget_gemini_api_key') || '';

const defaultFoodDB = [
    { name: '湯田ヨーグルト (ga・ra)', unit: 'g', base: 100, p: 6.4, f: 4.5, c: 5.0 },
    { name: '鶏むね肉 皮なし (生)', unit: 'g', base: 100, p: 22.3, f: 1.5, c: 0 },
    { name: '白米 (炊飯後)', unit: 'g', base: 100, p: 2.5, f: 0.3, c: 37.1 },
    { name: '卵 (全卵)', unit: '個', base: 1, p: 6.2, f: 5.2, c: 0.2 },
    { name: '納豆 (1パック)', unit: '個', base: 1, p: 8.3, f: 5.0, c: 6.0 },
    { name: '木綿豆腐', unit: 'g', base: 100, p: 6.6, f: 4.2, c: 1.6 },
    { name: '絹ごし豆腐', unit: 'g', base: 100, p: 4.9, f: 3.0, c: 1.7 },
    { name: 'キャベツ', unit: 'g', base: 100, p: 1.3, f: 0.2, c: 5.2 },
    { name: 'もやし', unit: 'g', base: 100, p: 1.7, f: 0.1, c: 2.6 },
    { name: 'ブロッコリー', unit: 'g', base: 100, p: 4.3, f: 0.5, c: 5.2 },
    { name: 'サーモン (鮭)', unit: 'g', base: 100, p: 22.5, f: 4.5, c: 0.1 }
];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadSettingsFromStorage();
    loadLogs();
    loadFoodDB();
    initDateAndTime();
    checkBmal1Time();
    updateDashboard();
    renderLogs();
    initFoodDatalist();
    
    document.getElementById('log-form').addEventListener('submit', handleFormSubmit);
    document.getElementById('input-date').addEventListener('change', handleDateChange);
    
    document.getElementById('btn-add-food').addEventListener('click', handleAddFood);
    document.getElementById('btn-show-custom-food').addEventListener('click', toggleCustomFoodForm);
    document.getElementById('btn-save-custom-food').addEventListener('click', saveCustomFood);
    document.getElementById('btn-ai-search').addEventListener('click', handleAISearch);
    
    // Receipt Scan Additions
    document.getElementById('btn-scan-receipt').addEventListener('click', () => {
        if (!geminiApiKey) {
            alert('レシート読取機能を利用するには、「⚙️設定」からAPIキーの登録が必要です。');
            openSettingsModal();
            return;
        }
        document.getElementById('input-receipt-image').click();
    });
    document.getElementById('input-receipt-image').addEventListener('change', handleReceiptScan);
    
    document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
    document.getElementById('btn-close-settings').addEventListener('click', closeSettingsModal);
    document.getElementById('btn-save-settings').addEventListener('click', saveSettings);
    
    document.getElementById('food-search').addEventListener('input', handleFoodSearchInput);
    
    // Auto calculate calories on input
    ['input-p', 'input-f', 'input-c'].forEach(id => {
        document.getElementById(id).addEventListener('input', calculateDynamicPFC);
    });
});

function loadLogs() {
    const data = localStorage.getItem('diet_budget_logs');
    if (data) {
        logs = JSON.parse(data);
        // Sort by date desc
        logs.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
}

function saveLogs() {
    localStorage.setItem('diet_budget_logs', JSON.stringify(logs));
}

function loadFoodDB() {
    const customData = localStorage.getItem('diet_budget_custom_foods');
    if (customData) {
        customFoods = JSON.parse(customData);
    }
    // Combine default and custom
    currentFoodDB = [...customFoods, ...defaultFoodDB];
}

function saveCustomFoodToStorage() {
    localStorage.setItem('diet_budget_custom_foods', JSON.stringify(customFoods));
    loadFoodDB();
    initFoodDatalist();
}

function initFoodDatalist() {
    const datalist = document.getElementById('food-datalist');
    datalist.innerHTML = '';
    currentFoodDB.forEach(food => {
        const option = document.createElement('option');
        option.value = food.name;
        datalist.appendChild(option);
    });
}

function handleFoodSearchInput(e) {
    const query = e.target.value;
    const matched = currentFoodDB.find(f => f.name === query);
    const label = document.getElementById('food-amount-label');
    const input = document.getElementById('food-amount');
    if (matched) {
        label.innerText = `分量 (${matched.unit})`;
        input.placeholder = matched.base;
    } else {
        label.innerText = `分量 (g)`;
        input.placeholder = '100';
    }
}

function handleAddFood() {
    const query = document.getElementById('food-search').value;
    let amount = parseFloat(document.getElementById('food-amount').value);
    
    if (!query) {
        alert('食品名を入力または選択してください。');
        return;
    }
    
    const matched = currentFoodDB.find(f => f.name === query);
    
    if (!matched) {
        // If not found in DB, fallback assuming text input as 100g = 0 unless they use custom
        alert('その食品はデータベースにありません。「マイ食品を登録」から追加してください。');
        return;
    }

    if (isNaN(amount) || amount <= 0) {
        amount = matched.base; // Default to base amount
    }

    // Calculate ratio
    const ratio = amount / matched.base;
    const addP = matched.p * ratio;
    const addF = matched.f * ratio;
    const addC = matched.c * ratio;

    // Add to input fields
    const currentP = parseFloat(document.getElementById('input-p').value) || 0;
    const currentF = parseFloat(document.getElementById('input-f').value) || 0;
    const currentC = parseFloat(document.getElementById('input-c').value) || 0;

    // Use toFixed to avoid weird float issues, then convert back to float
    document.getElementById('input-p').value = parseFloat((currentP + addP).toFixed(1));
    document.getElementById('input-f').value = parseFloat((currentF + addF).toFixed(1));
    document.getElementById('input-c').value = parseFloat((currentC + addC).toFixed(1));

    // Reset adder fields
    document.getElementById('food-search').value = '';
    document.getElementById('food-amount').value = '';
    document.getElementById('food-amount-label').innerText = '分量 (g)';
    
    calculateDynamicPFC(); // Update UI
    
    // Quick visual feedback (change button text briefly)
    const btn = document.getElementById('btn-add-food');
    const originalText = btn.innerText;
    btn.innerText = '✅ 加算しました！';
    setTimeout(() => { btn.innerText = originalText; }, 1500);
}

function toggleCustomFoodForm() {
    const form = document.getElementById('custom-food-form');
    form.classList.toggle('hidden');
}

function saveCustomFood() {
    const name = document.getElementById('custom-food-name').value.trim();
    const p = parseFloat(document.getElementById('custom-food-p').value);
    const f = parseFloat(document.getElementById('custom-food-f').value);
    const c = parseFloat(document.getElementById('custom-food-c').value);
    const unit = document.getElementById('custom-food-unit').value;

    if (!name || isNaN(p) || isNaN(f) || isNaN(c)) {
        alert('食品名とP・F・Cの数値をすべて入力してください。');
        return;
    }

    // base is 100 for 'g', 1 for '個'
    const base = unit === 'g' ? 100 : 1;

    // Check for duplicates
    if (currentFoodDB.some(food => food.name === name)) {
        alert('同じ名前の食品がすでに存在します。別の名前にしてください。');
        return;
    }

    const newFood = { name, unit, base, p, f, c };
    customFoods.push(newFood);
    saveCustomFoodToStorage();

    // Reset and close form
    document.getElementById('custom-food-name').value = '';
    document.getElementById('custom-food-p').value = '';
    document.getElementById('custom-food-f').value = '';
    document.getElementById('custom-food-c').value = '';
    toggleCustomFoodForm();

    alert('マイ食品を追加しました！検索候補に表示されます。');
}

function loadSettingsFromStorage() {
    const s = localStorage.getItem('diet_budget_settings');
    if (s) {
        const parsed = JSON.parse(s);
        TARGET_CAL = parsed.cal || 2200;
        BUDGET_WEEK = parsed.budget || 10000;
        T_P = parsed.p || 150;
        T_F = parsed.f || 60;
        T_C = parsed.c || 265;
        BASE_RICE_GO = parsed.rice || 1.5;
    }
}

function saveSettingsToStorage() {
    localStorage.setItem('diet_budget_settings', JSON.stringify({
        cal: TARGET_CAL,
        budget: BUDGET_WEEK,
        p: T_P,
        f: T_F,
        c: T_C,
        rice: BASE_RICE_GO
    }));
}

function openSettingsModal() {
    document.getElementById('input-api-key').value = geminiApiKey;
    document.getElementById('setting-cal').value = TARGET_CAL;
    document.getElementById('setting-budget').value = BUDGET_WEEK;
    document.getElementById('setting-p').value = T_P;
    document.getElementById('setting-f').value = T_F;
    document.getElementById('setting-c').value = T_C;
    document.getElementById('setting-rice').value = BASE_RICE_GO;
    
    document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettingsModal() {
    document.getElementById('settings-modal').classList.add('hidden');
}

function saveSettings() {
    const key = document.getElementById('input-api-key').value.trim();
    geminiApiKey = key;
    localStorage.setItem('diet_budget_gemini_api_key', key);
    
    TARGET_CAL = parseInt(document.getElementById('setting-cal').value) || 2200;
    BUDGET_WEEK = parseInt(document.getElementById('setting-budget').value) || 10000;
    T_P = parseFloat(document.getElementById('setting-p').value) || 150;
    T_F = parseFloat(document.getElementById('setting-f').value) || 60;
    T_C = parseFloat(document.getElementById('setting-c').value) || 265;
    BASE_RICE_GO = parseFloat(document.getElementById('setting-rice').value) || 1.5;
    
    saveSettingsToStorage();
    updateDashboard(); // Appy new targets instantly
    
    closeSettingsModal();
    alert('設定を保存し、ダッシュボードに反映しました。');
}

async function handleAISearch() {
    const aiBtn = document.getElementById('btn-ai-search');
    
    if (!geminiApiKey) {
        alert('AI機能を利用するには、「⚙️設定」からAPIキーの登録が必要です。');
        openSettingsModal();
        return;
    }

    const query = document.getElementById('food-search').value.trim();
    const amountVal = document.getElementById('food-amount').value.trim();
    const labelStr = document.getElementById('food-amount-label').innerText.replace('分量', '').trim();
    let amountStr = amountVal ? `${amountVal}${labelStr}` : '指定なし(一般的な1人前程度)';

    if (!query) {
        alert('AIに推測させたい食品名を入力してください。（例：「吉野家の牛丼(並)」など）');
        return;
    }

    const promptText = `食品名「${query}」の分量「${amountStr}」に含まれる栄養素(PFC)を推定してください。以下のフォーマットによるJSONオブジェクトのみを返してください。マークダウン(バッククォート等)や追加の説明文、単位などは一切不要です。純粋なJSONテキストのみ出力してください。例: {"p": 20.5, "f": 10.0, "c": 5.0}`;

    aiBtn.disabled = true;
    const originalText = aiBtn.innerText;
    aiBtn.innerText = '⏳ AI推測中...';

    try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }],
                generationConfig: {
                    temperature: 0.1,
                }
            })
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        const textResponse = data.candidates[0].content.parts[0].text.trim();
        
        // より強力なJSON抽出（会話文が混ざった場合への対策）
        const jsonMatch = textResponse.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            throw new Error("AIが正しいJSON形式で回答しませんでした。回答内容: " + textResponse);
        }
        
        const pfcResult = JSON.parse(jsonMatch[0]);

        const addP = parseFloat(pfcResult.p) || 0;
        const addF = parseFloat(pfcResult.f) || 0;
        const addC = parseFloat(pfcResult.c) || 0;

        const currentP = parseFloat(document.getElementById('input-p').value) || 0;
        const currentF = parseFloat(document.getElementById('input-f').value) || 0;
        const currentC = parseFloat(document.getElementById('input-c').value) || 0;

        document.getElementById('input-p').value = parseFloat((currentP + addP).toFixed(1));
        document.getElementById('input-f').value = parseFloat((currentF + addF).toFixed(1));
        document.getElementById('input-c').value = parseFloat((currentC + addC).toFixed(1));

        document.getElementById('food-search').value = '';
        document.getElementById('food-amount').value = '';
        calculateDynamicPFC(); // Update Form UI immediately
        
        aiBtn.innerText = '✅ AI加算完了';
        setTimeout(() => {
            aiBtn.innerText = originalText;
            aiBtn.disabled = false;
        }, 2000);

    } catch (error) {
        console.error('AI Search Error:', error);
        alert('AIへの問い合わせに失敗しました。\n【エラー原因】\n' + error.message + '\n\n※「Failed to fetch」の場合：広告ブロックやセキュリティアプリが通信を遮断しています。\n※「API Error: 400 や 403」の場合：APIキーが無効、またはGoogle側で未有効化です。');
        aiBtn.innerText = originalText;
        aiBtn.disabled = false;
    }
}

async function handleReceiptScan(e) {
    const file = e.target.files[0];
    if (!file) return;

    const btn = document.getElementById('btn-scan-receipt');
    const ogText = btn.innerHTML;
    btn.innerText = '⏳ 読取中...';
    btn.disabled = true;

    try {
        const base64Image = await resizeImageToBase64(file);
        const promptText = "このレシート画像の『合計金額(円)』を読み取り、カンマを除いた『数字のみ』を返してください。例：「1500」等。数字以外の文字は一切含めないでください。";
        
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: promptText },
                        {
                            inline_data: {
                                mime_type: "image/jpeg",
                                data: base64Image.split(',')[1]
                            }
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0.1,
                }
            })
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        const textResponse = data.candidates[0].content.parts[0].text.trim();
        
        const match = textResponse.match(/\d+/);
        if (match) {
            document.getElementById('input-expense').value = match[0];
            btn.innerHTML = '✅ 完了';
        } else {
            alert('金額が読み取れませんでした。手動で入力してください。');
            btn.innerHTML = '❌ 失敗';
        }

    } catch (error) {
        console.error("Receipt Scan Error: ", error);
        alert('読み取りに失敗しました。\n【詳細】\n' + error.message);
        btn.innerHTML = '❌ エラー';
    } finally {
        setTimeout(() => {
            btn.innerHTML = ogText;
            btn.disabled = false;
        }, 2500);
        e.target.value = ''; // Input Reset
    }
}

function resizeImageToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 800; // Resize to max 800px
                let width = img.width;
                let height = img.height;

                if (width > MAX_WIDTH) {
                    height = Math.round(height * MAX_WIDTH / width);
                    width = MAX_WIDTH;
                }
                
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                // Convert downsized image to JPEG format base64
                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

function initDateAndTime() {
    const today = new Date();
    // YYYY-MM-DD format based on local time
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    document.getElementById('input-date').value = `${yyyy}-${mm}-${dd}`;
}

function checkBmal1Time() {
    const currentHour = new Date().getHours();
    // BMAL1 peak is usually considered between 22:00 and 02:00
    if (currentHour >= 22 || currentHour < 2) {
        document.getElementById('bmal1-alert').classList.remove('hidden');
    } else {
        document.getElementById('bmal1-alert').classList.add('hidden');
    }
}

function handleFormSubmit(e) {
    e.preventDefault();
    
    const date = document.getElementById('input-date').value;
    const weight = parseFloat(document.getElementById('input-weight').value);
    const p = parseFloat(document.getElementById('input-p').value) || 0;
    const f = parseFloat(document.getElementById('input-f').value) || 0;
    const c = parseFloat(document.getElementById('input-c').value) || 0;
    const veggie = document.getElementById('input-veggie').checked;
    const expense = parseInt(document.getElementById('input-expense').value) || 0;
    const memo = document.getElementById('input-memo').value;
    
    // Check for existing log for the day
    const existingIndex = logs.findIndex(log => log.date === date);
    
    const newLog = {
        id: existingIndex >= 0 ? logs[existingIndex].id : Date.now().toString(),
        date, weight, p, f, c, veggie, expense, memo
    };
    
    if (existingIndex >= 0) {
        logs[existingIndex] = newLog;
    } else {
        logs.push(newLog);
    }
    
    logs.sort((a, b) => new Date(b.date) - new Date(a.date));
    saveLogs();
    
    updateDashboard();
    renderLogs();
    
    // Reset inputs, keep current date unless they want to log another day, usually reset form partially
    document.getElementById('input-weight').value = '';
    document.getElementById('input-p').value = '';
    document.getElementById('input-f').value = '';
    document.getElementById('input-c').value = '';
    document.getElementById('input-veggie').checked = false;
    document.getElementById('input-expense').value = '';
    document.getElementById('input-memo').value = '';
    document.getElementById('form-title').innerText = 'Add Log';
    
    calculateDynamicPFC(); // reset UI
    
    alert('記録を保存しました！');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleDateChange(e) {
    const date = e.target.value;
    const existing = logs.find(log => log.date === date);
    if (existing) {
        loadLogToForm(existing);
    } else {
        document.getElementById('input-weight').value = '';
        document.getElementById('input-p').value = '';
        document.getElementById('input-f').value = '';
        document.getElementById('input-c').value = '';
        document.getElementById('input-veggie').checked = false;
        document.getElementById('input-expense').value = '';
        document.getElementById('input-memo').value = '';
        document.getElementById('form-title').innerText = 'Add Log';
        calculateDynamicPFC();
    }
}

function loadLogToForm(log) {
    document.getElementById('input-date').value = log.date;
    document.getElementById('input-weight').value = log.weight;
    document.getElementById('input-p').value = log.p;
    document.getElementById('input-f').value = log.f;
    document.getElementById('input-c').value = log.c;
    document.getElementById('input-veggie').checked = log.veggie;
    document.getElementById('input-expense').value = log.expense || 0;
    document.getElementById('input-memo').value = log.memo || '';
    document.getElementById('form-title').innerText = '✏️ Edit Log (編集中)';
    calculateDynamicPFC();
}

function getTodayLog() {
    const yyyy = new Date().getFullYear();
    const mm = String(new Date().getMonth() + 1).padStart(2, '0');
    const dd = String(new Date().getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    
    return logs.find(log => log.date === todayStr);
}

// Function to calculate start of the week (Monday)
function getStartOfWeek(dateStr) {
    const d = new Date(dateStr);
    const day = d.getDay();
    // if day is Sunday (0), Monday is 6 days ago. else Monday is (day-1) days ago.
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    monday.setHours(0,0,0,0);
    return monday;
}

function calculateDynamicPFC() {
    const p = parseFloat(document.getElementById('input-p').value) || 0;
    const f = parseFloat(document.getElementById('input-f').value) || 0;
    const c = parseFloat(document.getElementById('input-c').value) || 0;
    
    updatePFCUI(p, f, c);
}

function updatePFCUI(p, f, c) {
    const cals = Math.round((p * 4) + (f * 9) + (c * 4));
    
    document.getElementById('cal-current').innerText = cals.toLocaleString();
    const diff = cals - TARGET_CAL;
    const diffEl = document.getElementById('cal-diff');
    if (diff > 0) {
        diffEl.innerText = `+${diff.toLocaleString()} kcal オーバー`;
        diffEl.classList.add('over-cal');
    } else {
        diffEl.innerText = `残り ${Math.abs(diff).toLocaleString()} kcal`;
        diffEl.classList.remove('over-cal');
    }
    
    // Update labels to settings
    document.getElementById('label-p').innerText = `タンパク質(P) ${T_P}g`;
    document.getElementById('label-f').innerText = `脂質(F) ${T_F}g`;
    document.getElementById('label-c').innerText = `炭水化物(C) ${T_C}g`;
    
    document.getElementById('cal-target').innerText = TARGET_CAL;
    
    // Update bars
    document.getElementById('bar-p').style.width = Math.min((p / T_P) * 100, 100) + '%';
    document.getElementById('bar-f').style.width = Math.min((f / T_F) * 100, 100) + '%';
    document.getElementById('bar-c').style.width = Math.min((c / T_C) * 100, 100) + '%';
    
    document.getElementById('text-p').innerText = `${p.toFixed(1)}g`;
    document.getElementById('text-f').innerText = `${f.toFixed(1)}g`;
    document.getElementById('text-c').innerText = `${c.toFixed(1)}g`;
    
    // Dynamic Rice Information Calculation
    // Base 1.5go = 225g raw rice => P 13.7, F 2.0, C 173.5
    // Scaling based on BASE_RICE_GO
    const ratio = BASE_RICE_GO / 1.5;
    const riceP = (13.7 * ratio).toFixed(1);
    const riceF = (2.0 * ratio).toFixed(1);
    const riceC = (173.5 * ratio).toFixed(1);
    
    document.getElementById('rice-base-info').innerText = `🍚 ベースの米(${BASE_RICE_GO}合): タンパク質(P) ${riceP}g / 脂質(F) ${riceF}g / 炭水化物(C) ${riceC}g`;
    
    // Remaining Carb excluding Rice
    const cRemain = Math.max(0, T_C - riceC - c);
    document.getElementById('c-remain-noth-rice').innerText = cRemain.toFixed(1);
    
    // Recommendation logic (Show if Protein is low (<80% of goal), meaning if it's currently low in the daily log)
    // To make it helpful, we show it when they haven't met the goal for today.
    if (p > 0 && p < T_P * 0.8) {
        document.getElementById('yuda-recommendation').classList.remove('hidden');
    } else {
        document.getElementById('yuda-recommendation').classList.add('hidden');
    }
}

function updateDashboard() {
    const todayLog = getTodayLog();
    if (todayLog) {
        updatePFCUI(todayLog.p, todayLog.f, todayLog.c);
    } else {
        updatePFCUI(0, 0, 0);
    }
    
    // Calculate Weekly Budget (Mon to Sun)
    const todayStr = new Date().toISOString().split('T')[0]; // Using local YYYY-MM-DD might be better, parsing standard Date
    const todayL = new Date();
    const yyyy = todayL.getFullYear();
    const mm = String(todayL.getMonth() + 1).padStart(2, '0');
    const dd = String(todayL.getDate()).padStart(2, '0');
    
    const monday = getStartOfWeek(`${yyyy}-${mm}-${dd}T00:00:00`);
    
    let weeklyExpense = 0;
    const startOfWeekTime = monday.getTime();
    const endOfWeekTime = startOfWeekTime + (7 * 24 * 60 * 60 * 1000) - 1; // sunday end

    logs.forEach(log => {
        const d = new Date(`${log.date}T00:00:00`).getTime();
        if (d >= startOfWeekTime && d <= endOfWeekTime) {
            weeklyExpense += (log.expense || 0);
        }
    });

    document.getElementById('budget-current').innerText = weeklyExpense.toLocaleString();
    const budgetPct = Math.min((weeklyExpense / BUDGET_WEEK) * 100, 100);
    const budgetBar = document.getElementById('bar-budget');
    budgetBar.style.width = budgetPct + '%';
    document.getElementById('budget-target').innerText = BUDGET_WEEK.toLocaleString();
    
    if (weeklyExpense > BUDGET_WEEK) {
        budgetBar.classList.remove('bg-green');
        budgetBar.classList.add('bg-red');
        document.getElementById('budget-alert').classList.remove('hidden');
    } else {
        budgetBar.classList.remove('bg-red');
        budgetBar.classList.add('bg-green');
        document.getElementById('budget-alert').classList.add('hidden');
    }
    
    updateChart();
}

function updateChart() {
    // get recent dates sorted by date asc (oldest first)
    // we want a contiguous 7 days or just whatever dates are logged.
    // Chart js line chart does best with consecutive points.
    const recentLogs = [...logs].slice(0, 30).reverse();
    
    if (recentLogs.length === 0) return;
    
    const labels = [];
    const movingAvgs = [];
    
    for (let i = 0; i < recentLogs.length; i++) {
        labels.push(recentLogs[i].date.substring(5).replace('-', '/')); // MM/DD
        
        let sum = 0;
        let count = 0;
        // 7-day window ending at current day (recentLogs[i])
        for (let j = Math.max(0, i - 6); j <= i; j++) {
            sum += recentLogs[j].weight;
            count++;
        }
        movingAvgs.push((sum / count).toFixed(2));
    }
    
    const ctx = document.getElementById('weightChart').getContext('2d');
    if (chartInstance) {
        chartInstance.destroy();
    }
    
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: '7日間移動平均 (kg)',
                data: movingAvgs,
                borderColor: '#14b8a6',
                backgroundColor: 'rgba(20, 184, 166, 0.1)',
                borderWidth: 3,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#14b8a6',
                pointBorderWidth: 2,
                pointRadius: 4,
                fill: true,
                tension: 0.3
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    min: function(context) { /* Auto adjust based on min value, but anchor near 90 mostly */
                        const minVal = Math.min(...movingAvgs);
                        return Math.floor(minVal - 1);
                    },
                    suggestedMax: 95
                },
                x: {
                    grid: { display: false }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    titleFont: { size: 14, family: 'Inter' },
                    bodyFont: { size: 14, family: 'Inter' },
                    padding: 12,
                    cornerRadius: 8,
                    displayColors: false
                }
            }
        }
    });
}

function renderLogs() {
    const list = document.getElementById('log-list');
    list.innerHTML = '';
    
    if (logs.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted); font-size:14px; text-align:center;">まだ記録がありません。</p>';
        return;
    }
    
    logs.slice(0, 5).forEach(log => {
        const item = document.createElement('div');
        item.className = 'log-item';
        
        const cals = Math.round((log.p * 4) + (log.f * 9) + (log.c * 4));
        
        item.innerHTML = `
            <div class="log-header">
                <span>${log.date.replace(/-/g, '/')} ${log.veggie ? '🥦済' : ''}</span>
                <span style="display:flex; align-items:center; gap:8px;">
                    ${log.weight} kg
                    <button onclick="editLog('${log.id}')" class="btn-delete-log" title="この記録を編集する" style="font-size:14px; opacity:1;">✏️</button>
                    <button onclick="deleteLog('${log.id}', '${log.date}')" class="btn-delete-log" title="この記録を削除する">🗑️</button>
                </span>
            </div>
            <div class="log-details">
                摂取: ${cals.toLocaleString()} kcal | 支出: ${log.expense.toLocaleString()}円<br>
                ${log.memo ? `<span style="display:inline-block; margin-top:4px; padding:4px 8px; background:#f1f5f9; border-radius:4px; font-size:12px;">✏️ ${log.memo}</span>` : ''}
            </div>
        `;
        list.appendChild(item);
    });
}

// 削除機能のグローバル関数
window.deleteLog = function(id, dateStr) {
    if (confirm(`本当に ${dateStr} の記録（および家計簿・体重データ）を削除しますか？\n※この操作は取り消せません。`)) {
        logs = logs.filter(log => log.id !== id);
        saveLogs();
        updateDashboard();
        renderLogs();
        // もし今日の記録を消した場合はフォームもリセットする（利便性のため）
        const todayStr = document.getElementById('input-date').value;
        if (dateStr === todayStr) {
            document.getElementById('input-weight').value = '';
            document.getElementById('input-p').value = '';
            document.getElementById('input-f').value = '';
            document.getElementById('input-c').value = '';
            document.getElementById('input-expense').value = '';
            document.getElementById('input-memo').value = '';
            calculateDynamicPFC();
        }
        alert(`${dateStr} の記録を削除しました。`);
    }
};

// 編集機能のグローバル関数
window.editLog = function(id) {
    const log = logs.find(log => log.id === id);
    if (log) {
        loadLogToForm(log);
        window.scrollTo({ top: document.getElementById('log-form').offsetTop - 20, behavior: 'smooth' });
    }
};
