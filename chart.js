"use strict";

document.addEventListener("DOMContentLoaded", function () {
    const chartContainer = document.getElementById("chartContainer");
    const selector = document.getElementById("xAxisSelector");
    const chartCanvas = document.getElementById("kritikalChart");
    const chartInfo = document.getElementById("landslideChartInfo");

    if (!chartContainer || !selector || !chartCanvas) {
        console.error(
            "Komponen grafik longsor tidak lengkap. Pastikan #chartContainer, " +
            "#xAxisSelector, dan #kritikalChart tersedia."
        );
        return;
    }

    const MODEL_AMBANG = Object.freeze({
        A: Object.freeze({
            a: 5.2968,
            b: -0.147,
            durasiMin: 1,
            durasiMax: 15,
            persamaan: "I = 5,2968 D^-0,147",
            warnaGaris: "#2563eb"
        }),
        B: Object.freeze({
            a: 5.478,
            b: -0.213,
            durasiMin: 1,
            durasiMax: 15,
            persamaan: "I = 5,478 D^-0,213",
            warnaGaris: "#059669"
        }),
        C: Object.freeze({
            a: 5.6315,
            b: -0.211,
            durasiMin: 1,
            durasiMax: 12,
            persamaan: "I = 5,6315 D^-0,211",
            warnaGaris: "#7c3aed"
        })
    });

    const CHART_OPTIONS = Object.freeze({
        kumulatif_3_hari: Object.freeze({
            mode: "kumulatif",
            xKey: "kumulatif_3_hari",
            yKey: "intensitas_anteseden",
            simbolX: "R3",
            simbolY: "Ia",
            namaKumulatif: "Kumulatif 3 hari",
            xLabel: "Kumulatif 3 Hari (mm)",
            yLabel: "Intensitas Hujan Anteseden (mm/hari)",
            title: "Ambang Kumulatif 3 Hari vs Intensitas Anteseden",
            showLegend: true
        }),
        kumulatif_5_hari: Object.freeze({
            mode: "kumulatif",
            xKey: "kumulatif_5_hari",
            yKey: "intensitas_anteseden",
            simbolX: "R5",
            simbolY: "Ia",
            namaKumulatif: "Kumulatif 5 hari",
            xLabel: "Kumulatif 5 Hari (mm)",
            yLabel: "Intensitas Hujan Anteseden (mm/hari)",
            title: "Ambang Kumulatif 5 Hari vs Intensitas Anteseden",
            showLegend: true
        }),
        ambang_A: Object.freeze({
            mode: "ambang",
            region: "A",
            xLabel: "Durasi Hujan Kritis (hari)",
            title: "Ambang Hujan Region A"
        }),
        ambang_B: Object.freeze({
            mode: "ambang",
            region: "B",
            xLabel: "Durasi Hujan Kritis (hari)",
            title: "Ambang Hujan Region B"
        }),
        ambang_C: Object.freeze({
            mode: "ambang",
            region: "C",
            xLabel: "Durasi Hujan Kritis (hari)",
            title: "Ambang Hujan Region C"
        })
    });

    let chartInstance = null;
    let dataCache = null;
    let requestPromise = null;

    function buatTanggalLokal(tahun, bulan, hari) {
        const tanggal = new Date(
            Number(tahun),
            Number(bulan) - 1,
            Number(hari),
            12,
            0,
            0,
            0
        );

        if (
            tanggal.getFullYear() !== Number(tahun) ||
            tanggal.getMonth() !== Number(bulan) - 1 ||
            tanggal.getDate() !== Number(hari)
        ) {
            return null;
        }

        return tanggal;
    }

    function parseTanggal(value) {
        if (!value) {
            return null;
        }

        const teks = String(value).trim();

        let cocok = teks.match(
            /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/
        );

        if (cocok) {
            return buatTanggalLokal(cocok[1], cocok[2], cocok[3]);
        }

        cocok = teks.match(
            /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/
        );

        if (cocok) {
            return buatTanggalLokal(cocok[3], cocok[2], cocok[1]);
        }

        const hasilBawaan = new Date(teks);

        return Number.isNaN(hasilBawaan.getTime())
            ? null
            : hasilBawaan;
    }

    function parseAngka(value) {
        if (value === null || value === undefined || value === "") {
            return NaN;
        }

        const angka = Number(
            String(value)
                .trim()
                .replace(",", ".")
        );

        return Number.isFinite(angka) ? angka : NaN;
    }

    function normalisasiText(value) {
        return String(value || "")
            .trim()
            .toLowerCase();
    }

    function normalisasiRegion(value) {
        const region = String(value || "")
            .trim()
            .toUpperCase();

        return Object.prototype.hasOwnProperty.call(MODEL_AMBANG, region)
            ? region
            : "";
    }

    function ambilFilterAktif() {
        if (typeof window.getAppliedMapFilters === "function") {
            return window.getAppliedMapFilters();
        }

        return {
            tanggalAwal: "",
            tanggalAkhir: "",
            provinsi: "semua"
        };
    }

    function cocokDenganFilterChart(item, filter) {
        const provinsiFilter = filter.provinsi || "semua";
        const cocokProvinsi =
            provinsiFilter === "semua" ||
            normalisasiText(item.provinsi).includes(
                normalisasiText(provinsiFilter)
            );

        if (!cocokProvinsi) {
            return false;
        }

        const tanggalAwal = parseTanggal(filter.tanggalAwal);
        const tanggalAkhir = parseTanggal(filter.tanggalAkhir);

        if (!tanggalAwal && !tanggalAkhir) {
            return true;
        }

        const tanggalItem = parseTanggal(item.tanggal);

        if (!tanggalItem) {
            return false;
        }

        if (tanggalAwal && tanggalItem < tanggalAwal) {
            return false;
        }

        if (tanggalAkhir && tanggalItem > tanggalAkhir) {
            return false;
        }

        return true;
    }

    function hitungIntensitasModel(region, durasi) {
        const model = MODEL_AMBANG[region];

        if (!model || !Number.isFinite(durasi) || durasi <= 0) {
            return NaN;
        }

        return model.a * Math.pow(durasi, model.b);
    }

    function buatGarisAmbang(region) {
        const model = MODEL_AMBANG[region];

        if (!model) {
            return [];
        }

        const garis = [];
        const jumlahTitik = 160;

        for (let i = 0; i < jumlahTitik; i += 1) {
            const rasio = i / (jumlahTitik - 1);
            const durasi =
                model.durasiMin *
                Math.pow(
                    model.durasiMax / model.durasiMin,
                    rasio
                );

            garis.push({
                x: durasi,
                y: hitungIntensitasModel(region, durasi)
            });
        }

        return garis;
    }

    function hitungRegresiLinear(titik) {
        if (!Array.isArray(titik) || titik.length < 2) {
            return null;
        }

        const n = titik.length;
        let jumlahX = 0;
        let jumlahY = 0;
        let jumlahXX = 0;
        let jumlahXY = 0;
        let xMin = Infinity;
        let xMax = -Infinity;

        titik.forEach(function (point) {
            jumlahX += point.x;
            jumlahY += point.y;
            jumlahXX += point.x * point.x;
            jumlahXY += point.x * point.y;
            xMin = Math.min(xMin, point.x);
            xMax = Math.max(xMax, point.x);
        });

        const penyebut = n * jumlahXX - jumlahX * jumlahX;

        // Regresi tidak terdefinisi bila seluruh nilai X sama.
        if (!Number.isFinite(penyebut) || Math.abs(penyebut) < 1e-12) {
            return null;
        }

        const slope =
            (n * jumlahXY - jumlahX * jumlahY) / penyebut;
        const intercept = (jumlahY - slope * jumlahX) / n;
        const rataY = jumlahY / n;

        let jumlahKuadratTotal = 0;
        let jumlahKuadratResidual = 0;

        titik.forEach(function (point) {
            const prediksi = slope * point.x + intercept;
            jumlahKuadratTotal += Math.pow(point.y - rataY, 2);
            jumlahKuadratResidual += Math.pow(point.y - prediksi, 2);
        });

        let rSquared;

        if (jumlahKuadratTotal < 1e-12) {
            rSquared = jumlahKuadratResidual < 1e-12 ? 1 : 0;
        } else {
            rSquared = 1 - jumlahKuadratResidual / jumlahKuadratTotal;
        }

        return {
            slope: slope,
            intercept: intercept,
            rSquared: rSquared,
            n: n,
            xMin: xMin,
            xMax: xMax
        };
    }

    function prediksiRegresi(regresi, x) {
        if (!regresi || !Number.isFinite(x)) {
            return NaN;
        }

        return regresi.slope * x + regresi.intercept;
    }

    function hitungBatasAtasNice(nilaiMaksimum, jumlahInterval) {
        if (!Number.isFinite(nilaiMaksimum) || nilaiMaksimum <= 0) {
            return 1;
        }

        const interval = Math.max(2, Number(jumlahInterval) || 8);
        const nilaiDenganRuang = nilaiMaksimum * 1.08;
        const langkahMentah = nilaiDenganRuang / interval;
        const pangkat = Math.pow(
            10,
            Math.floor(Math.log10(langkahMentah))
        );
        const rasio = langkahMentah / pangkat;
        let faktor;

        if (rasio <= 1) {
            faktor = 1;
        } else if (rasio <= 2) {
            faktor = 2;
        } else if (rasio <= 5) {
            faktor = 5;
        } else {
            faktor = 10;
        }

        const langkah = faktor * pangkat;
        return Math.ceil(nilaiDenganRuang / langkah) * langkah;
    }

    function buatBatasGrafikKumulatif(titik) {
        let xMaksimum = 0;
        let yMaksimum = 0;

        titik.forEach(function (point) {
            xMaksimum = Math.max(xMaksimum, point.x);
            yMaksimum = Math.max(yMaksimum, point.y);
        });

        return {
            xMin: 0,
            xMax: hitungBatasAtasNice(xMaksimum, 8),
            yMin: 0,
            yMax: hitungBatasAtasNice(yMaksimum, 8)
        };
    }

    function tambahTitikUnik(daftar, point) {
        const toleransi = 1e-9;
        const sudahAda = daftar.some(function (item) {
            return (
                Math.abs(item.x - point.x) <= toleransi &&
                Math.abs(item.y - point.y) <= toleransi
            );
        });

        if (!sudahAda) {
            daftar.push(point);
        }
    }

    function buatGarisRegresi(regresi, batas) {
        if (!regresi || !batas) {
            return [];
        }

        const kandidat = [];
        const toleransi = 1e-9;
        const dalamRentang = function (nilai, minimum, maksimum) {
            return nilai >= minimum - toleransi &&
                nilai <= maksimum + toleransi;
        };

        const yPadaXMin = prediksiRegresi(regresi, batas.xMin);
        if (dalamRentang(yPadaXMin, batas.yMin, batas.yMax)) {
            tambahTitikUnik(kandidat, {
                x: batas.xMin,
                y: Math.min(batas.yMax, Math.max(batas.yMin, yPadaXMin))
            });
        }

        const yPadaXMax = prediksiRegresi(regresi, batas.xMax);
        if (dalamRentang(yPadaXMax, batas.yMin, batas.yMax)) {
            tambahTitikUnik(kandidat, {
                x: batas.xMax,
                y: Math.min(batas.yMax, Math.max(batas.yMin, yPadaXMax))
            });
        }

        if (Math.abs(regresi.slope) > toleransi) {
            const xPadaYMin =
                (batas.yMin - regresi.intercept) / regresi.slope;
            if (dalamRentang(xPadaYMin, batas.xMin, batas.xMax)) {
                tambahTitikUnik(kandidat, {
                    x: Math.min(batas.xMax, Math.max(batas.xMin, xPadaYMin)),
                    y: batas.yMin
                });
            }

            const xPadaYMax =
                (batas.yMax - regresi.intercept) / regresi.slope;
            if (dalamRentang(xPadaYMax, batas.xMin, batas.xMax)) {
                tambahTitikUnik(kandidat, {
                    x: Math.min(batas.xMax, Math.max(batas.xMin, xPadaYMax)),
                    y: batas.yMax
                });
            }
        }

        if (kandidat.length < 2) {
            return [
                {
                    x: batas.xMin,
                    y: prediksiRegresi(regresi, batas.xMin)
                },
                {
                    x: batas.xMax,
                    y: prediksiRegresi(regresi, batas.xMax)
                }
            ];
        }

        let pasanganTerjauh = [kandidat[0], kandidat[1]];
        let jarakTerjauh = -Infinity;

        for (let i = 0; i < kandidat.length; i += 1) {
            for (let j = i + 1; j < kandidat.length; j += 1) {
                const dx = kandidat[j].x - kandidat[i].x;
                const dy = kandidat[j].y - kandidat[i].y;
                const jarak = dx * dx + dy * dy;

                if (jarak > jarakTerjauh) {
                    jarakTerjauh = jarak;
                    pasanganTerjauh = [kandidat[i], kandidat[j]];
                }
            }
        }

        pasanganTerjauh.sort(function (a, b) {
            return a.x - b.x;
        });

        return pasanganTerjauh;
    }

    function formatKoefisien(value, digit) {
        return Math.abs(value).toLocaleString("id-ID", {
            minimumFractionDigits: digit,
            maximumFractionDigits: digit
        });
    }

    function formatPersamaanRegresi(regresi, simbolX, simbolY) {
        const tandaIntercept = regresi.intercept >= 0 ? "+" : "−";

        return (
            `${simbolY || "I"} = ${regresi.slope.toLocaleString("id-ID", {
                minimumFractionDigits: 4,
                maximumFractionDigits: 4
            })} ${simbolX} ${tandaIntercept} ` +
            `${formatKoefisien(regresi.intercept, 4)}`
        );
    }

    function urutkanTitik(titik) {
        titik.sort(function (a, b) {
            if (a.x === b.x) {
                return a.y - b.y;
            }

            return a.x - b.x;
        });
    }

    function buatMetadataTitik(item, x, y, tambahan) {
        return {
            x: x,
            y: y,
            id: item.id || null,
            kode: item.kode || "-",
            provinsi: item.provinsi || "-",
            lokasi: item.nama_stasiun || item.lokasi || "-",
            tanggal: item.tanggal || "-",
            region: normalisasiRegion(item.region),
            ...tambahan
        };
    }

    function muatData() {
        if (Array.isArray(dataCache)) {
            return Promise.resolve(dataCache);
        }

        if (requestPromise) {
            return requestPromise;
        }

        requestPromise = fetch("get_data.php?v=" + Date.now())
            .then(function (response) {
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }

                return response.json();
            })
            .then(function (data) {
                if (!Array.isArray(data)) {
                    const pesan = data && data.error
                        ? data.error
                        : "Respons data grafik bukan array.";

                    throw new Error(pesan);
                }

                dataCache = data;
                return dataCache;
            })
            .finally(function () {
                requestPromise = null;
            });

        return requestPromise;
    }

    function setChartInfo(text, type) {
        if (!chartInfo) {
            return;
        }

        chartInfo.textContent = text;
        chartInfo.dataset.type = type || "info";
    }

    function tampilkanPesanKosong(pesan) {
        if (chartInstance) {
            chartInstance.destroy();
            chartInstance = null;
        }

        const ctx = chartCanvas.getContext("2d");
        const width = chartCanvas.clientWidth || 600;
        const height = chartCanvas.clientHeight || 320;
        const ratio = window.devicePixelRatio || 1;

        chartCanvas.width = Math.max(1, Math.floor(width * ratio));
        chartCanvas.height = Math.max(1, Math.floor(height * ratio));
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.font = "14px Poppins";
        ctx.fillStyle = "#64748b";
        ctx.textAlign = "center";
        ctx.fillText(pesan, width / 2, 52);
        setChartInfo(pesan, "warning");
    }

    function tooltipBarisDasar(raw) {
        const hasil = [];

        if (raw.kode && raw.kode !== "-") {
            hasil.push(`Kode: ${raw.kode}`);
        }

        if (raw.provinsi && raw.provinsi !== "-") {
            hasil.push(`Provinsi: ${raw.provinsi}`);
        }

        if (raw.lokasi && raw.lokasi !== "-") {
            hasil.push(`Lokasi: ${raw.lokasi}`);
        }

        if (raw.tanggal && raw.tanggal !== "-") {
            hasil.push(`Tanggal: ${raw.tanggal}`);
        }

        if (raw.region) {
            hasil.push(`Region: ${raw.region}`);
        }

        return hasil;
    }

    function formatAngkaTooltip(value, digitMaksimum) {
        return Number(value).toLocaleString("id-ID", {
            minimumFractionDigits: 0,
            maximumFractionDigits: digitMaksimum
        });
    }

    function buatTooltipCallbacks(xLabel, mode) {
        return {
            title: function (contexts) {
                if (!contexts.length) {
                    return "";
                }

                return contexts[0].dataset.label || "Data";
            },
            label: function (context) {
                if (context.dataset.isRegressionLine) {
                    return [
                        `${context.dataset.kumulatifLabel}: ${formatAngkaTooltip(context.parsed.x, 2)} mm`,
                        `Prediksi regresi: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                    ];
                }

                if (context.dataset.isThresholdLine) {
                    if (context.dataset.thresholdKind === "kumulatif") {
                        return [
                            `${context.dataset.kumulatifLabel}: ${formatAngkaTooltip(context.parsed.x, 2)} mm`,
                            `Intensitas ambang: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                        ];
                    }

                    return [
                        `Durasi: ${formatAngkaTooltip(context.parsed.x, 2)} hari`,
                        `Intensitas ambang: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                    ];
                }

                if (context.dataset.isBoundaryPoint) {
                    const rawBatas = context.raw || {};
                    const barisBatas = [
                        rawBatas.namaTitik || "Titik batas atas",
                        `X: ${formatAngkaTooltip(context.parsed.x, 3)} mm`,
                        `Y: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                    ];

                    if (rawBatas.statusAmbangKumulatif) {
                        barisBatas.push(
                            `Posisi: ${rawBatas.statusAmbangKumulatif}`
                        );
                    }

                    return barisBatas;
                }

                const raw = context.raw || {};
                const lines = tooltipBarisDasar(raw);

                if (mode === "ambang") {
                    lines.push(
                        `Durasi kritis: ${formatAngkaTooltip(context.parsed.x, 2)} hari`
                    );
                    lines.push(
                        `Intensitas kritis: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                    );

                    if (Number.isFinite(raw.intensitasModel)) {
                        lines.push(
                            `Intensitas model: ${formatAngkaTooltip(raw.intensitasModel, 3)} mm/hari`
                        );
                    }

                    if (raw.statusAmbang) {
                        lines.push(`Status: ${raw.statusAmbang}`);
                    }

                    if (raw.cakupanModel) {
                        lines.push(`Cakupan: ${raw.cakupanModel}`);
                    }

                    return lines;
                }

                lines.push(
                    `${xLabel}: ${formatAngkaTooltip(context.parsed.x, 2)}`
                );
                lines.push(
                    `Intensitas anteseden: ${formatAngkaTooltip(context.parsed.y, 3)} mm/hari`
                );

                if (raw.statusAmbangKumulatif) {
                    lines.push(`Posisi: ${raw.statusAmbangKumulatif}`);
                }

                return lines;
            }
        };
    }

    function hitungKuantil(nilaiUrut, q) {
        if (!Array.isArray(nilaiUrut) || nilaiUrut.length === 0) {
            return NaN;
        }

        const posisi = (nilaiUrut.length - 1) * q;
        const bawah = Math.floor(posisi);
        const atas = Math.ceil(posisi);

        if (bawah === atas) {
            return nilaiUrut[bawah];
        }

        const fraksi = posisi - bawah;

        return (
            nilaiUrut[bawah] +
            fraksi * (nilaiUrut[atas] - nilaiUrut[bawah])
        );
    }

    function ambilSebaranUtama(titik) {
        if (!Array.isArray(titik) || titik.length < 4) {
            return Array.isArray(titik) ? titik.slice() : [];
        }

        const nilaiX = titik
            .map(function (point) {
                return point.x;
            })
            .sort(function (a, b) {
                return a - b;
            });

        const q1 = hitungKuantil(nilaiX, 0.25);
        const q3 = hitungKuantil(nilaiX, 0.75);
        const iqr = q3 - q1;

        const batasKanan = q3 + 1.5 * iqr;
        const sebaranUtama = titik.filter(function (point) {
            return point.x <= batasKanan;
        });

        return sebaranUtama.length >= 2
            ? sebaranUtama
            : titik.slice();
    }

    function ambilYTerbesarPerX(titik) {
        const maksimumPerX = new Map();

        titik.forEach(function (point) {
            const kunci = Number(point.x).toPrecision(14);
            const sebelumnya = maksimumPerX.get(kunci);

            if (!sebelumnya || point.y > sebelumnya.y) {
                maksimumPerX.set(kunci, point);
            }
        });

        return Array.from(maksimumPerX.values()).sort(
            function (a, b) {
                if (a.x === b.x) {
                    return b.y - a.y;
                }

                return a.x - b.x;
            }
        );
    }

    function hasilCross(o, a, b) {
        return (
            (a.x - o.x) * (b.y - o.y) -
            (a.y - o.y) * (b.x - o.x)
        );
    }

    function buatSelubungAtas(titik) {
        const titikUrut = ambilYTerbesarPerX(titik);

        if (titikUrut.length <= 2) {
            return titikUrut;
        }

        const selubung = [];

        titikUrut.forEach(function (point) {
            while (
                selubung.length >= 2 &&
                hasilCross(
                    selubung[selubung.length - 2],
                    selubung[selubung.length - 1],
                    point
                ) >= 0
            ) {
                selubung.pop();
            }

            selubung.push(point);
        });

        return selubung;
    }

    function bentukModelDariPasangan(titik1, titik2) {
        if (
            !titik1 ||
            !titik2 ||
            titik2.x <= titik1.x ||
            titik2.y >= titik1.y
        ) {
            return null;
        }

        const slope =
            (titik2.y - titik1.y) /
            (titik2.x - titik1.x);

        const intercept =
            titik1.y - slope * titik1.x;

        const xIntercept =
            Math.abs(slope) > 1e-12
                ? -intercept / slope
                : NaN;

        if (
            !Number.isFinite(slope) ||
            !Number.isFinite(intercept) ||
            !Number.isFinite(xIntercept) ||
            slope >= 0 ||
            intercept <= 0 ||
            xIntercept <= 0
        ) {
            return null;
        }

        return {
            slope: slope,
            intercept: intercept,
            xIntercept: xIntercept,
            titik1: {
                ...titik1,
                namaTitik: "Titik batas 1"
            },
            titik2: {
                ...titik2,
                namaTitik: "Titik batas 2"
            },
            sumber: "Dua titik selubung atas data hasil filter"
        };
    }

    function buatModelDuaTitikDinamis(titikValid) {
        if (
            !Array.isArray(titikValid) ||
            titikValid.length < 2
        ) {
            return null;
        }

        const sebaranUtama = ambilSebaranUtama(titikValid);
        const selubungAtas = buatSelubungAtas(sebaranUtama);

        if (selubungAtas.length < 2) {
            return null;
        }

        let modelTerbaik = null;
        let nilaiTerbaik = Infinity;
        let bentangTerbaik = -Infinity;
        const toleransi = 1e-9;


        for (let i = 0; i < selubungAtas.length - 1; i += 1) {
            for (let j = i + 1; j < selubungAtas.length; j += 1) {
                const model = bentukModelDariPasangan(
                    selubungAtas[i],
                    selubungAtas[j]
                );

                if (!model) {
                    continue;
                }

                let totalJarak = 0;
                let membatasiSemua = true;

                for (let k = 0; k < sebaranUtama.length; k += 1) {
                    const point = sebaranUtama[k];
                    const prediksi =
                        model.slope * point.x +
                        model.intercept;

                    if (prediksi + toleransi < point.y) {
                        membatasiSemua = false;
                        break;
                    }

                    totalJarak += prediksi - point.y;
                }

                if (!membatasiSemua) {
                    continue;
                }

                const rataJarak =
                    totalJarak / sebaranUtama.length;
                const bentangX =
                    model.titik2.x - model.titik1.x;

                if (
                    rataJarak < nilaiTerbaik - toleransi ||
                    (
                        Math.abs(rataJarak - nilaiTerbaik) <= toleransi &&
                        bentangX > bentangTerbaik
                    )
                ) {
                    modelTerbaik = model;
                    nilaiTerbaik = rataJarak;
                    bentangTerbaik = bentangX;
                }
            }
        }

        // Fallback: bila tidak ada pasangan yang membatasi seluruh sebaran,
        // gunakan pasangan menurun dengan bentang X paling luas pada hull.
        if (!modelTerbaik) {
            let bentangMaksimum = -Infinity;

            for (let i = 0; i < selubungAtas.length - 1; i += 1) {
                for (let j = i + 1; j < selubungAtas.length; j += 1) {
                    const model = bentukModelDariPasangan(
                        selubungAtas[i],
                        selubungAtas[j]
                    );

                    if (!model) {
                        continue;
                    }

                    const bentang =
                        model.titik2.x - model.titik1.x;

                    if (bentang > bentangMaksimum) {
                        modelTerbaik = model;
                        bentangMaksimum = bentang;
                    }
                }
            }
        }

        return modelTerbaik;
    }

    function prediksiAmbangKumulatif(model, x) {
        if (!model || !Number.isFinite(x)) {
            return NaN;
        }

        return model.slope * x + model.intercept;
    }

    function buatBatasGrafikDuaTitik(titik, model) {
        let xMaksimumData = 0;
        let yMaksimumData = 0;

        titik.forEach(function (point) {
            xMaksimumData = Math.max(xMaksimumData, point.x);
            yMaksimumData = Math.max(yMaksimumData, point.y);
        });

        const xKandidat = [
            xMaksimumData,
            model.titik1.x,
            model.titik2.x,
            Number.isFinite(model.xIntercept) && model.xIntercept > 0
                ? model.xIntercept
                : 0
        ];
        const yKandidat = [
            yMaksimumData,
            model.titik1.y,
            model.titik2.y,
            model.intercept > 0 ? model.intercept : 0
        ];

        return {
            xMin: 0,
            xMax: hitungBatasAtasNice(Math.max.apply(null, xKandidat), 8),
            yMin: 0,
            yMax: hitungBatasAtasNice(Math.max.apply(null, yKandidat), 8)
        };
    }

    function buatGarisDuaTitik(model, batas) {
        if (!model || !batas) {
            return [];
        }

        const titikGaris = [];
        const yPadaNol = model.intercept;

        if (Number.isFinite(yPadaNol) && yPadaNol >= batas.yMin) {
            titikGaris.push({
                x: batas.xMin,
                y: Math.min(batas.yMax, yPadaNol)
            });
        }

        if (
            Number.isFinite(model.xIntercept) &&
            model.xIntercept >= batas.xMin &&
            model.xIntercept <= batas.xMax
        ) {
            titikGaris.push({
                x: model.xIntercept,
                y: batas.yMin
            });
        } else {
            const yPadaXMax = prediksiAmbangKumulatif(model, batas.xMax);
            titikGaris.push({
                x: batas.xMax,
                y: Math.min(
                    batas.yMax,
                    Math.max(batas.yMin, yPadaXMax)
                )
            });
        }

        titikGaris.sort(function (a, b) {
            return a.x - b.x;
        });

        return titikGaris;
    }

    function formatPersamaanDuaTitik(model, simbolX, simbolY) {
        const tanda = model.slope >= 0 ? "+" : "−";

        return (
            `${simbolY || "I"} = ` +
            `${formatKoefisien(model.intercept, 4)} ${tanda} ` +
            `${formatKoefisien(model.slope, 4)} ${simbolX || "R"}`
        );
    }

    function renderGrafikKumulatifDuaTitik(data, config, filter) {
        const titikValid = [];
        let jumlahTidakValid = 0;

        data.forEach(function (item) {
            if (!cocokDenganFilterChart(item, filter)) {
                return;
            }

            const nilaiKumulatif = parseAngka(item[config.xKey]);
            const intensitasAnteseden = parseAngka(item[config.yKey]);

            if (
                !Number.isFinite(nilaiKumulatif) ||
                !Number.isFinite(intensitasAnteseden) ||
                nilaiKumulatif < 0 ||
                intensitasAnteseden < 0
            ) {
                jumlahTidakValid += 1;
                return;
            }

            titikValid.push(
                buatMetadataTitik(
                    item,
                    nilaiKumulatif,
                    intensitasAnteseden,
                    {}
                )
            );
        });

        urutkanTitik(titikValid);

        if (titikValid.length === 0) {
            tampilkanPesanKosong(
                `Data ${config.namaKumulatif.toLowerCase()} dan intensitas anteseden tidak tersedia untuk filter aktif.`
            );
            return;
        }

        const modelAmbang = buatModelDuaTitikDinamis(titikValid);

        if (!modelAmbang || modelAmbang.slope >= 0) {
            tampilkanPesanKosong(
                "Data hasil filter tidak cukup untuk membentuk garis ambang dua titik yang menurun."
            );
            return;
        }

        const batasGrafik = buatBatasGrafikDuaTitik(
            titikValid,
            modelAmbang
        );
        const diAtasAmbang = [];
        const diBawahAmbang = [];

        titikValid.forEach(function (point) {
            const nilaiModel = prediksiAmbangKumulatif(
                modelAmbang,
                point.x
            );
            const intensitasAmbang = Math.max(
                batasGrafik.yMin,
                nilaiModel
            );
            const selisih = point.y - intensitasAmbang;
            const pointDenganAmbang = {
                ...point,
                intensitasAmbangKumulatif: intensitasAmbang,
                selisihAmbangKumulatif: selisih,
                statusAmbangKumulatif: selisih >= 0
                    ? "Di atas/tepat garis ambang"
                    : "Di bawah garis ambang"
            };

            if (selisih >= 0) {
                diAtasAmbang.push(pointDenganAmbang);
            } else {
                diBawahAmbang.push(pointDenganAmbang);
            }
        });

        const persamaan = formatPersamaanDuaTitik(
            modelAmbang,
            config.simbolX,
            config.simbolY
        );
        const titikBatasDataset = [
            modelAmbang.titik1,
            modelAmbang.titik2
        ].map(function (point) {
            const nilaiModel = prediksiAmbangKumulatif(
                modelAmbang,
                point.x
            );
            const intensitasAmbang = Math.max(
                batasGrafik.yMin,
                nilaiModel
            );
            const selisih = point.y - intensitasAmbang;

            return {
                ...point,
                intensitasAmbangKumulatif: intensitasAmbang,
                selisihAmbangKumulatif: selisih,
                statusAmbangKumulatif: selisih >= 0
                    ? "Di atas/tepat garis ambang"
                    : "Di bawah garis ambang"
            };
        });
        const warnaIsiTitikBatas = titikBatasDataset.map(
            function (point) {
                return point.selisihAmbangKumulatif >= 0
                    ? "rgba(220, 38, 38, 0.92)"
                    : "rgba(14, 165, 233, 0.92)";
            }
        );
        const warnaTepiTitikBatas = titikBatasDataset.map(
            function (point) {
                return point.selisihAmbangKumulatif >= 0
                    ? "rgba(153, 27, 27, 1)"
                    : "rgba(3, 105, 161, 1)";
            }
        );

        setChartInfo(
            `${config.namaKumulatif} • ${modelAmbang.sumber} • ` +
            `P1 = (${formatAngkaTooltip(modelAmbang.titik1.x, 3)}, ` +
            `${formatAngkaTooltip(modelAmbang.titik1.y, 3)}) • ` +
            `P2 = (${formatAngkaTooltip(modelAmbang.titik2.x, 3)}, ` +
            `${formatAngkaTooltip(modelAmbang.titik2.y, 3)}) • ` +
            `${persamaan} • potong Y = ${formatAngkaTooltip(modelAmbang.intercept, 3)} • ` +
            `potong X = ${formatAngkaTooltip(modelAmbang.xIntercept, 3)} • ` +
            `n = ${titikValid.length} • di atas ambang = ${diAtasAmbang.length} • ` +
            `di bawah ambang = ${diBawahAmbang.length}` +
            (jumlahTidakValid > 0
                ? ` • data tidak valid = ${jumlahTidakValid}`
                : ""),
            "model"
        );

        buatChart({
            mode: "kumulatif",
            title: config.title,
            xLabel: config.xLabel,
            yLabel: config.yLabel,
            xScaleType: "linear",
            yScaleType: "linear",
            xMin: batasGrafik.xMin,
            xMax: batasGrafik.xMax,
            yMin: batasGrafik.yMin,
            yMax: batasGrafik.yMax,
            showLegend: true,
            datasets: [
                {
                    type: "scatter",
                    label: `Di atas/tepat ambang (n = ${diAtasAmbang.length})`,
                    data: diAtasAmbang,
                    backgroundColor: "rgba(220, 38, 38, 0.78)",
                    borderColor: "rgba(153, 27, 27, 1)",
                    borderWidth: 1,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    showLine: false,
                    order: 2
                },
                {
                    type: "scatter",
                    label: `Di bawah ambang (n = ${diBawahAmbang.length})`,
                    data: diBawahAmbang,
                    backgroundColor: "rgba(14, 165, 233, 0.76)",
                    borderColor: "rgba(3, 105, 161, 1)",
                    borderWidth: 1,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    showLine: false,
                    order: 2
                },
                {
                    type: "scatter",
                    label: "Dua titik selubung atas",
                    data: titikBatasDataset,
                    backgroundColor: warnaIsiTitikBatas,
                    borderColor: warnaTepiTitikBatas,
                    borderWidth: 2,
                    pointRadius: 7,
                    pointHoverRadius: 9,
                    showLine: false,
                    isBoundaryPoint: true,
                    showInLegend: false,
                    order: 1
                },
                {
                    type: "line",
                    label: `${persamaan} `,
                    data: buatGarisDuaTitik(modelAmbang, batasGrafik),
                    borderColor: "#f97316",
                    backgroundColor: "#f97316",
                    borderWidth: 3,
                    borderDash: [10, 8],
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false,
                    tension: 0,
                    isThresholdLine: true,
                    thresholdKind: "kumulatif",
                    kumulatifLabel: config.namaKumulatif,
                    showInLegend: true,
                    order: 0
                }
            ]
        });
    }

    function renderGrafikKumulatif(data, config, filter) {
        renderGrafikKumulatifDuaTitik(data, config, filter);
    }

    function renderGrafikAmbang(data, config, filter) {
        const region = config.region;
        const model = MODEL_AMBANG[region];
        const diAtasAmbang = [];
        const diBawahAmbang = [];
        let jumlahEkstrapolasi = 0;

        data.forEach(function (item) {
            if (!cocokDenganFilterChart(item, filter)) {
                return;
            }

            if (normalisasiRegion(item.region) !== region) {
                return;
            }

            const durasi = parseAngka(item.durasi_kritis);
            const intensitas = parseAngka(item.intensitas_kritis);

            if (
                !Number.isFinite(durasi) ||
                !Number.isFinite(intensitas) ||
                durasi <= 0 ||
                intensitas <= 0
            ) {
                return;
            }

            const intensitasModel = hitungIntensitasModel(
                region,
                durasi
            );
            const dalamRentang =
                durasi >= model.durasiMin &&
                durasi <= model.durasiMax;
            const statusAmbang =
                intensitas >= intensitasModel
                    ? "Di atas/tepat pada ambang"
                    : "Di bawah ambang";

            if (!dalamRentang) {
                jumlahEkstrapolasi += 1;
            }

            const point = buatMetadataTitik(
                item,
                durasi,
                intensitas,
                {
                    intensitasModel: intensitasModel,
                    statusAmbang: statusAmbang,
                    cakupanModel: dalamRentang
                        ? "Dalam rentang model"
                        : "Ekstrapolasi"
                }
            );

            if (intensitas >= intensitasModel) {
                diAtasAmbang.push(point);
            } else {
                diBawahAmbang.push(point);
            }
        });

        const jumlahData = diAtasAmbang.length + diBawahAmbang.length;

        if (jumlahData === 0) {
            tampilkanPesanKosong(
                `Data Region ${region} tidak tersedia untuk filter aktif.`
            );
            return;
        }

        setChartInfo(
            `Region ${region} • ${model.persamaan} • rentang model ` +
            `${model.durasiMin}–${model.durasiMax} hari • n = ${jumlahData} • ` +
            `di atas ambang = ${diAtasAmbang.length} • di bawah ambang = ${diBawahAmbang.length}` +
            (jumlahEkstrapolasi > 0
                ? ` • ekstrapolasi = ${jumlahEkstrapolasi}`
                : ""),
            "model"
        );

        buatChart({
            mode: "ambang",
            title: config.title,
            xLabel: config.xLabel,
            yLabel: "Intensitas Hujan Kritis (mm/hari)",
            xScaleType: "logarithmic",
            yScaleType: "logarithmic",
            showLegend: true,
            datasets: [
                {
                    type: "scatter",
                    label: `Di atas ambang (n = ${diAtasAmbang.length})`,
                    data: diAtasAmbang,
                    backgroundColor: "rgba(220, 38, 38, 0.72)",
                    borderColor: "rgba(153, 27, 27, 1)",
                    borderWidth: 1,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    showLine: false,
                    order: 1
                },
                {
                    type: "scatter",
                    label: `Di bawah ambang (n = ${diBawahAmbang.length})`,
                    data: diBawahAmbang,
                    backgroundColor: "rgba(245, 158, 11, 0.78)",
                    borderColor: "rgba(180, 83, 9, 1)",
                    borderWidth: 1,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    showLine: false,
                    order: 1
                },
                {
                    type: "line",
                    label: `${model.persamaan} (${model.durasiMin}–${model.durasiMax} hari)`,
                    data: buatGarisAmbang(region),
                    borderColor: model.warnaGaris,
                    backgroundColor: model.warnaGaris,
                    borderWidth: 3,
                    pointRadius: 0,
                    pointHoverRadius: 0,
                    fill: false,
                    tension: 0,
                    isThresholdLine: true,
                    thresholdKind: "durasi_region",
                    order: 0
                }
            ]
        });
    }

    function buatChart(config) {
        if (chartInstance) {
            chartInstance.destroy();
            chartInstance = null;
        }

        const modeKumulatif = config.mode === "kumulatif";
        const tampilkanLegenda = Boolean(config.showLegend);

        chartInstance = new Chart(
            chartCanvas.getContext("2d"),
            {
                type: "scatter",
                data: {
                    datasets: config.datasets
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    parsing: false,
                    normalized: false,
                    layout: {
                        padding: {
                            left: 8,
                            right: 20,
                            top: 4,
                            bottom: 4
                        }
                    },
                    interaction: {
                        mode: "nearest",
                        intersect: false
                    },
                    animation: {
                        duration: 450,
                        easing: "easeOutQuart"
                    },
                    scales: {
                        x: {
                            type: config.xScaleType,
                            beginAtZero: modeKumulatif,
                            min: modeKumulatif
                                ? config.xMin
                                : undefined,
                            max: modeKumulatif
                                ? config.xMax
                                : undefined,
                            suggestedMin: modeKumulatif &&
                                !Number.isFinite(config.xMin)
                                ? 0
                                : undefined,
                            bounds: modeKumulatif
                                ? "ticks"
                                : undefined,
                            grace: modeKumulatif
                                ? 0
                                : undefined,
                            title: {
                                display: true,
                                text: config.xLabel,
                                color: "#273142",
                                padding: {
                                    top: 12,
                                    bottom: 2
                                },
                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            },
                            ticks: {
                                color: "#475569",
                                autoSkip: true,
                                maxTicksLimit: modeKumulatif
                                    ? 9
                                    : undefined,
                                minRotation: 0,
                                maxRotation: 0,
                                padding: 8,
                                callback: function (value) {
                                    const angka = Number(value);

                                    return Number.isFinite(angka)
                                        ? angka.toLocaleString(
                                            "id-ID",
                                            {
                                                maximumFractionDigits: 0
                                            }
                                        )
                                        : value;
                                }
                            },
                            grid: {
                                color: "rgba(148, 163, 184, 0.18)"
                            }
                        },
                        y: {
                            type: config.yScaleType,
                            beginAtZero: modeKumulatif,
                            min: modeKumulatif
                                ? config.yMin
                                : undefined,
                            max: modeKumulatif
                                ? config.yMax
                                : undefined,
                            suggestedMin: modeKumulatif &&
                                !Number.isFinite(config.yMin)
                                ? 0
                                : undefined,
                            bounds: modeKumulatif
                                ? "ticks"
                                : undefined,
                            grace: modeKumulatif
                                ? 0
                                : undefined,
                            title: {
                                display: true,
                                text: config.yLabel ||
                                    "Intensitas Hujan Harian (mm/hari)",
                                color: "#273142",
                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            },
                            ticks: {
                                color: "#475569",
                                maxTicksLimit: modeKumulatif
                                    ? 10
                                    : undefined,
                                callback: function (value) {
                                    const angka = Number(value);

                                    return Number.isFinite(angka)
                                        ? angka.toLocaleString(
                                            "id-ID",
                                            {
                                                maximumFractionDigits: 2
                                            }
                                        )
                                        : value;
                                }
                            },
                            grid: {
                                color: "rgba(148, 163, 184, 0.18)"
                            }
                        }
                    },
                    plugins: {
                        title: {
                            display: true,
                            text: config.title,
                            color: "#172033",
                            font: {
                                size: 15,
                                weight: "600"
                            },
                            padding: {
                                bottom: 12
                            }
                        },
                        legend: {
                            display: tampilkanLegenda,
                            labels: {
                                color: "#334155",
                                usePointStyle: true,
                                boxWidth: 10,
                                padding: 14,
                                filter: function (legendItem, chartData) {
                                    const dataset =
                                        chartData.datasets[legendItem.datasetIndex];

                                    return dataset.showInLegend !== false;
                                },
                                font: {
                                    size: 11
                                }
                            }
                        },
                        tooltip: {
                            backgroundColor: "rgba(15, 23, 42, 0.92)",
                            titleColor: "#ffffff",
                            bodyColor: "#ffffff",
                            padding: 10,
                            cornerRadius: 7,
                            displayColors: tampilkanLegenda,
                            callbacks: buatTooltipCallbacks(
                                config.xLabel,
                                config.mode
                            )
                        }
                    }
                }
            }
        );
    }

    function tampilkanChart(jenisGrafik) {
        const config = CHART_OPTIONS[jenisGrafik];

        if (!config) {
            tampilkanPesanKosong("Jenis grafik tidak dikenali.");
            return;
        }

        setChartInfo("Memuat data grafik…", "loading");

        muatData()
            .then(function (data) {
                const filter = ambilFilterAktif();

                if (config.mode === "kumulatif") {
                    renderGrafikKumulatif(data, config, filter);
                    return;
                }

                renderGrafikAmbang(data, config, filter);
            })
            .catch(function (error) {
                console.error("Gagal memuat grafik:", error);
                tampilkanPesanKosong(
                    "Gagal memuat data grafik. Periksa get_data.php dan konsol browser."
                );
            });
    }

    function updateChart() {
        tampilkanChart(selector.value);
    }

    selector.addEventListener("change", updateChart);
    window.addEventListener("mapFilterChanged", updateChart);

    updateChart();
});
