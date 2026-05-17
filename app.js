let currentBalance = 0;

document.addEventListener('DOMContentLoaded', async () => {
    await openDB();
    await updateBalance();
    setupEventListeners();
    checkAndNotifyPayments();
    setInterval(checkAndNotifyPayments, 3600000);
    
    // Bugünün ayını göster
    const bugun = new Date();
    const cariAy = `${bugun.getFullYear()}-${String(bugun.getMonth()+1).padStart(2,'0')}`;
    document.getElementById('maasAy').value = cariAy;
    
    // Daha önce girilmiş maaş varsa göster
    const onceki = await getAylikMaas(cariAy);
    if (onceki) {
        document.getElementById('sonMaasBilgi').innerHTML = `${cariAy} için kayıtlı brüt: ${onceki.brütTutar} TL`;
    }
});

function setupEventListeners() {
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            document.getElementById(tabId).classList.add('active');
        });
    });

    // Gelir formu
    document.getElementById('gelirForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tip = document.getElementById('gelirTip').value;
        const tutar = parseFloat(document.getElementById('gelirTutar').value);
        const tarih = document.getElementById('gelirTarih').value;
        const aciklama = document.getElementById('gelirAciklama').value;
        
        await addGelir({ tip, tutar, tarih, aciklama: aciklama || '', otomatik: false });
        document.getElementById('gelirForm').reset();
        await updateBalance();
        alert('Gelir eklendi');
    });

    // Gider formu
    document.getElementById('giderForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const tip = document.getElementById('giderTip').value;
        const ad = document.getElementById('giderAd').value;
        const tutar = parseFloat(document.getElementById('giderTutar').value);
        const tarih = document.getElementById('giderTarih').value;
        
        await addGider({ tip, ad, tutar, tarih });
        document.getElementById('giderForm').reset();
        await updateBalance();
        alert('Gider eklendi');
    });

    // Liste filtreleri
    document.getElementById('listGelirBtn').addEventListener('click', () => showList('gelir'));
    document.getElementById('listGiderBtn').addEventListener('click', () => showList('gider'));
    
    // YENİ: Maaş formu
    document.getElementById('maasForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const ay = document.getElementById('maasAy').value;
        const brütTutar = parseFloat(document.getElementById('maasTutar').value);
        
        await setAylikMaas(ay, brütTutar);
        await otomatikMaaşGelirleriniEkle(ay, brütTutar);
        await updateBalance();
        await showList('gelir');
        
        document.getElementById('sonMaasBilgi').innerHTML = `${ay} brüt ${brütTutar} TL kaydedildi. Maaş dilimleri otomatik eklendi.`;
        document.getElementById('maasTutar').value = '';
    });
    
    // Varsayılan liste
    showList('gelir');
}

async function updateBalance() {
    currentBalance = await getCurrentBalance();
    document.getElementById('currentBalance').innerHTML = `${currentBalance.toFixed(2)} TL`;
    if (currentBalance < 0) {
        document.querySelector('.amount').style.color = '#ffcccc';
    } else {
        document.querySelector('.amount').style.color = 'white';
    }
}

async function showList(type) {
    const container = document.getElementById('listContainer');
    const btnGelir = document.getElementById('listGelirBtn');
    const btnGider = document.getElementById('listGiderBtn');
    
    if (type === 'gelir') {
        btnGelir.classList.add('filter-active');
        btnGider.classList.remove('filter-active');
        const gelirler = await getAllGelirler();
        container.innerHTML = gelirler.length === 0 ? '<p>Henüz gelir yok</p>' : 
            gelirler.map(g => `<div class="list-item gelir-item">
                <span>${g.tarih} - ${g.tip === 'maas65' ? 'Maaş %65' : g.tip === 'maas35' ? 'Maaş %35' : 'Özel Ders'} ${g.aciklama ? '('+g.aciklama+')' : ''} ${g.otomatik ? '🤖' : ''}</span>
                <strong>+${g.tutar} TL</strong>
            </div>`).join('');
    } else {
        btnGider.classList.add('filter-active');
        btnGelir.classList.remove('filter-active');
        const giderler = await getAllGiderler();
        container.innerHTML = giderler.length === 0 ? '<p>Henüz gider yok</p>' : 
            giderler.map(g => `<div class="list-item gider-item">
                <span>${g.tarih} - ${g.ad} (${g.tip === 'standart' ? 'Standart' : 'Değişken'})</span>
                <strong>-${g.tutar} TL</strong>
            </div>`).join('');
    }
}

async function checkAndNotifyPayments() {
    const today = new Date().toISOString().slice(0, 10);
    const day = new Date().getDate();
    
    if (day === 10 || day === 25) {
        const giderler = await getAllGiderler();
        const todayGiders = giderler.filter(g => g.tarih === today);
        
        if (todayGiders.length > 0 && Notification.permission === 'granted') {
            navigator.serviceWorker.ready.then(registration => {
                registration.showNotification('⚠️ Ödeme Günü', {
                    body: `Bugün ${todayGiders.length} ödemeniz var. Toplam: ${todayGiders.reduce((s,g)=>s+g.tutar,0).toFixed(2)} TL`,
                    icon: 'icons/icon-192.png'
                });
            });
        }
    }
    
    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }
}