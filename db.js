const DB_NAME = 'ButceDB';
const DB_VERSION = 2;
let db = null;

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            db = request.result;
            resolve(db);
        };
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains('gelirler')) {
                db.createObjectStore('gelirler', { keyPath: 'id', autoIncrement: true });
            }
            if (!db.objectStoreNames.contains('giderler')) {
                db.createObjectStore('giderler', { keyPath: 'id', autoIncrement: true });
            }
            if (!db.objectStoreNames.contains('aylik_maas')) {
                db.createObjectStore('aylik_maas', { keyPath: 'ay' });
            }
        };
    });
}

async function addGelir(gelir) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('gelirler', 'readwrite');
        const store = tx.objectStore('gelirler');
        const req = store.add(gelir);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function addGider(gider) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('giderler', 'readwrite');
        const store = tx.objectStore('giderler');
        const req = store.add(gider);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function getAllGelirler() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('gelirler', 'readonly');
        const store = tx.objectStore('gelirler');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

async function getAllGiderler() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('giderler', 'readonly');
        const store = tx.objectStore('giderler');
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

async function getCurrentBalance() {
    const gelirler = await getAllGelirler();
    const giderler = await getAllGiderler();
    const totalGelir = gelirler.reduce((sum, g) => sum + g.tutar, 0);
    const totalGider = giderler.reduce((sum, g) => sum + g.tutar, 0);
    return totalGelir - totalGider;
}

// YENİ: Aylık brüt maaşı kaydet
async function setAylikMaas(ay, brütTutar) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('aylik_maas', 'readwrite');
        const store = tx.objectStore('aylik_maas');
        const req = store.put({ ay, brütTutar, guncellemeTarihi: new Date().toISOString() });
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

// YENİ: Aylık brüt maaşı oku
async function getAylikMaas(ay) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('aylik_maas', 'readonly');
        const store = tx.objectStore('aylik_maas');
        const req = store.get(ay);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

// YENİ: Maaşın %65 ve %35'ini otomatik oluştur
async function otomatikMaaşGelirleriniEkle(ay, brütMaaş) {
    const maas65 = brütMaaş * 0.65;
    const maas35 = brütMaaş * 0.35;
    const ayin10u = `${ay}-10`;
    const ayin25i = `${ay}-25`;
    
    const mevcutGelirler = await getAllGelirler();
    const zatenVar10 = mevcutGelirler.some(g => g.tarih === ayin10u && g.tip === 'maas65');
    const zatenVar25 = mevcutGelirler.some(g => g.tarih === ayin25i && g.tip === 'maas35');
    
    if (!zatenVar10) {
        await addGelir({
            tip: 'maas65',
            tutar: maas65,
            tarih: ayin10u,
            aciklama: `${ay} ayı maaş %65 (10'unda)`,
            otomatik: true
        });
    }
    
    if (!zatenVar25) {
        await addGelir({
            tip: 'maas35',
            tutar: maas35,
            tarih: ayin25i,
            aciklama: `${ay} ayı maaş %35 (25'inde)`,
            otomatik: true
        });
    }
}