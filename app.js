let currentBalance = 0;

document.addEventListener("DOMContentLoaded", async () => {
  await openDB();
  await updateBalance();
  // Raporlama için ay seçiciyi hazırla
  await aySeciciGuncelle();
  // Varsayılan olarak ilk ayı göster
  const ilkAy = document.getElementById("raporAy").value;
  if (ilkAy) await raporGoster(ilkAy);
  setupEventListeners();
  checkAndNotifyPayments();
  setInterval(checkAndNotifyPayments, 3600000);

  // Bugünün ayını göster
  const bugun = new Date();
  const cariAy = `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, "0")}`;
  document.getElementById("maasAy").value = cariAy;

  // Daha önce girilmiş maaş varsa göster
  const onceki = await getAylikMaas(cariAy);
  if (onceki) {
    document.getElementById("sonMaasBilgi").innerHTML =
      `${cariAy} için kayıtlı brüt: ${onceki.brütTutar} TL`;
  }
});

function setupEventListeners() {
  // Tab switching
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.dataset.tab;
      document
        .querySelectorAll(".tab-btn")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document
        .querySelectorAll(".tab-content")
        .forEach((c) => c.classList.remove("active"));
      document.getElementById(tabId).classList.add("active");
    });
  });
  // Raporlama butonu
  document.getElementById("raporGoster").addEventListener("click", async () => {
    const seciliAy = document.getElementById("raporAy").value;
    await raporGoster(seciliAy);
  });

  // Gelir formu
  document.getElementById("gelirForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tip = document.getElementById("gelirTip").value;
    const tutar = parseFloat(document.getElementById("gelirTutar").value);
    const tarih = document.getElementById("gelirTarih").value;
    const aciklama = document.getElementById("gelirAciklama").value;

    await addGelir({
      tip,
      tutar,
      tarih,
      aciklama: aciklama || "",
      otomatik: false,
    });
    document.getElementById("gelirForm").reset();
    await updateBalance();
    alert("Gelir eklendi");
  });

  // Gider formu
  document.getElementById("giderForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const tip = document.getElementById("giderTip").value;
    const ad = document.getElementById("giderAd").value;
    const tutar = parseFloat(document.getElementById("giderTutar").value);
    const tarih = document.getElementById("giderTarih").value;

    await addGider({ tip, ad, tutar, tarih });
    document.getElementById("giderForm").reset();
    await updateBalance();
    alert("Gider eklendi");
  });

  // Liste filtreleri
  document
    .getElementById("listGelirBtn")
    .addEventListener("click", () => showList("gelir"));
  document
    .getElementById("listGiderBtn")
    .addEventListener("click", () => showList("gider"));

  // YENİ: Maaş formu
  document.getElementById("maasForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const ay = document.getElementById("maasAy").value;
    const brütTutar = parseFloat(document.getElementById("maasTutar").value);

    await setAylikMaas(ay, brütTutar);
    await otomatikMaaşGelirleriniEkle(ay, brütTutar);
    await updateBalance();
    await showList("gelir");

    document.getElementById("sonMaasBilgi").innerHTML =
      `${ay} brüt ${brütTutar} TL kaydedildi. Maaş dilimleri otomatik eklendi.`;
    document.getElementById("maasTutar").value = "";
  });

  // Varsayılan liste
  showList("gelir");
}

async function updateBalance() {
  currentBalance = await getCurrentBalance();
  document.getElementById("currentBalance").innerHTML =
    `${currentBalance.toFixed(2)} TL`;
  if (currentBalance < 0) {
    document.querySelector(".amount").style.color = "#ffcccc";
  } else {
    document.querySelector(".amount").style.color = "white";
  }
}

async function showList(type) {
  const container = document.getElementById("listContainer");
  const btnGelir = document.getElementById("listGelirBtn");
  const btnGider = document.getElementById("listGiderBtn");

  if (type === "gelir") {
    btnGelir.classList.add("filter-active");
    btnGider.classList.remove("filter-active");
    const gelirler = await getAllGelirler();
    container.innerHTML =
      gelirler.length === 0
        ? "<p>Henüz gelir yok</p>"
        : gelirler
            .map(
              (g) => `<div class="list-item gelir-item">
                <span>${g.tarih} - ${g.tip === "maas65" ? "Maaş %65" : g.tip === "maas35" ? "Maaş %35" : "Özel Ders"} ${g.aciklama ? "(" + g.aciklama + ")" : ""} ${g.otomatik ? "🤖" : ""}</span>
                <strong>+${g.tutar} TL</strong>
            </div>`,
            )
            .join("");
  } else {
    btnGider.classList.add("filter-active");
    btnGelir.classList.remove("filter-active");
    const giderler = await getAllGiderler();
    container.innerHTML =
      giderler.length === 0
        ? "<p>Henüz gider yok</p>"
        : giderler
            .map(
              (g) => `<div class="list-item gider-item">
                <span>${g.tarih} - ${g.ad} (${g.tip === "standart" ? "Standart" : "Değişken"})</span>
                <strong>-${g.tutar} TL</strong>
            </div>`,
            )
            .join("");
  }
}

async function checkAndNotifyPayments() {
  const today = new Date().toISOString().slice(0, 10);
  const day = new Date().getDate();

  if (day === 10 || day === 25) {
    const giderler = await getAllGiderler();
    const todayGiders = giderler.filter((g) => g.tarih === today);

    if (todayGiders.length > 0 && Notification.permission === "granted") {
      navigator.serviceWorker.ready.then((registration) => {
        registration.showNotification("⚠️ Ödeme Günü", {
          body: `Bugün ${todayGiders.length} ödemeniz var. Toplam: ${todayGiders.reduce((s, g) => s + g.tutar, 0).toFixed(2)} TL`,
          icon: "icons/icon-192.png",
        });
      });
    }
  }

  if (Notification.permission === "default") {
    Notification.requestPermission();
  }
}
// ============ RAPORLAMA FONKSİYONLARI ============

// Tüm gelir ve giderleri aylara göre grupla
async function getAylikVeriler() {
  const gelirler = await getAllGelirler();
  const giderler = await getAllGiderler();

  const aylar = {};

  // Gelirleri grupla
  gelirler.forEach((g) => {
    const ay = g.tarih.substring(0, 7); // "2025-01"
    if (!aylar[ay])
      aylar[ay] = { gelir: 0, gider: 0, gelirDetay: [], giderDetay: [] };
    aylar[ay].gelir += g.tutar;
    aylar[ay].gelirDetay.push({
      aciklama: g.aciklama || g.tip,
      tutar: g.tutar,
    });
  });

  // Giderleri grupla
  giderler.forEach((g) => {
    const ay = g.tarih.substring(0, 7);
    if (!aylar[ay])
      aylar[ay] = { gelir: 0, gider: 0, gelirDetay: [], giderDetay: [] };
    aylar[ay].gider += g.tutar;
    aylar[ay].giderDetay.push({ ad: g.ad, tutar: g.tutar });
  });

  return aylar;
}

// Seçili aya ait raporu göster
async function raporGoster(ay) {
  const aylar = await getAylikVeriler();
  const ayVeri = aylar[ay] || {
    gelir: 0,
    gider: 0,
    gelirDetay: [],
    giderDetay: [],
  };
  const kalan = ayVeri.gelir - ayVeri.gider;

  // Aylık Özet
  const ozetHtml = `
        <div class="rapor-item">
            <span>💰 Toplam Gelir:</span>
            <span class="gelir-rengi">${ayVeri.gelir.toFixed(2)} TL</span>
        </div>
        <div class="rapor-item">
            <span>💸 Toplam Gider:</span>
            <span class="gider-rengi">${ayVeri.gider.toFixed(2)} TL</span>
        </div>
        <div class="rapor-item">
            <span>📌 Kalan Bütçe:</span>
            <span class="${kalan >= 0 ? "gelir-rengi" : "gider-rengi"}">${kalan.toFixed(2)} TL</span>
        </div>
        <div class="bar-container">
            <div class="bar-gelir" style="width: ${(ayVeri.gelir / (ayVeri.gelir + ayVeri.gider || 1)) * 100}%">
                ${((ayVeri.gelir / (ayVeri.gelir + ayVeri.gider || 1)) * 100).toFixed(1)}%
            </div>
        </div>
    `;
  document.getElementById("aylikOzet").innerHTML = ozetHtml;

  // En Yüksek Giderler
  const enBuyukGiderler = [...ayVeri.giderDetay]
    .sort((a, b) => b.tutar - a.tutar)
    .slice(0, 5);

  const giderHtml =
    enBuyukGiderler.length === 0
      ? "<p>Henüz gider yok</p>"
      : enBuyukGiderler
          .map(
            (g) => `
            <div class="rapor-item">
                <span>📉 ${g.ad}</span>
                <span class="gider-rengi">${g.tutar.toFixed(2)} TL</span>
            </div>
        `,
          )
          .join("");
  document.getElementById("enYuksekGiderler").innerHTML = giderHtml;

  // Aylara Göre Bütçe (son 6 ay)
  const sonAylar = Object.keys(aylar).sort().reverse().slice(0, 6).reverse();

  const butceHtml = sonAylar
    .map((a) => {
      const veri = aylar[a];
      const fark = (veri.gelir - veri.gider).toFixed(2);
      return `
            <div class="rapor-item">
                <span>📅 ${a}</span>
                <span class="${fark >= 0 ? "gelir-rengi" : "gider-rengi"}">${fark} TL</span>
            </div>
            <div class="bar-container">
                <div style="background: #3498db; width: ${Math.min(100, (Math.abs(fark) / (veri.gelir || 1)) * 100)}%; height: 8px;"></div>
            </div>
        `;
    })
    .join("");
  document.getElementById("aylikButceListesi").innerHTML =
    butceHtml || "<p>Henüz veri yok</p>";

  // Dağılım
  const toplam = ayVeri.gelir + ayVeri.gider;
  const gelirYuzde = toplam === 0 ? 0 : (ayVeri.gelir / toplam) * 100;
  const giderYuzde = toplam === 0 ? 0 : (ayVeri.gider / toplam) * 100;

  const dagilimHtml = `
        <div class="bar-container">
            <div class="bar-gelir" style="width: ${gelirYuzde}%; float: left;">
                Gelir ${gelirYuzde.toFixed(1)}%
            </div>
            <div class="bar-gider" style="width: ${giderYuzde}%; float: left;">
                Gider ${giderYuzde.toFixed(1)}%
            </div>
        </div>
        <div style="clear: both;"></div>
        <div class="yuzde-baslik">
            🎯 Gelir: %${gelirYuzde.toFixed(1)} | Gider: %${giderYuzde.toFixed(1)}
        </div>
    `;
  document.getElementById("dagilim").innerHTML = dagilimHtml;
}

// Ay seçiciyi güncelle (mevcut verilere göre)
async function aySeciciGuncelle() {
  const aylar = await getAylikVeriler();
  const ayListesi = Object.keys(aylar).sort().reverse();
  const select = document.getElementById("raporAy");

  if (ayListesi.length > 0) {
    select.innerHTML = ayListesi
      .map((ay) => {
        const [yil, ayNum] = ay.split("-");
        const ayAdi = new Date(yil, ayNum - 1).toLocaleString("tr-TR", {
          month: "long",
        });
        return `<option value="${ay}">${ayAdi} ${yil}</option>`;
      })
      .join("");
  } else {
    // Örnek veri yoksa cari ayı göster
    const bugun = new Date();
    const cariAy = `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, "0")}`;
    select.innerHTML = `<option value="${cariAy}">${cariAy}</option>`;
  }
}
