document.addEventListener("DOMContentLoaded", function () {
    const DEFAULT_FILTER = Object.freeze({
        tanggalAwal: "",
        tanggalAkhir: "",
        provinsi: "semua",
        longsor: true,
        banjir: true,
        dampak: false,
        idw: false
    });

    /*
     * Inisialisasi peta Leaflet.
     */
    const map = L.map("map", {
        zoomControl: true
    }).setView([-2.548926, 118.0148634], 5);

    /*
     * Pane IDW berada paling belakang.
     */
    map.createPane("idwPane");
    map.getPane("idwPane").style.zIndex = "350";
    map.getPane("idwPane").style.pointerEvents = "none";

    /*
     * Pane peta dampak berada di belakang titik kejadian.
     */
    map.createPane("impactPane");
    map.getPane("impactPane").style.zIndex = "390";
    map.getPane("impactPane").style.pointerEvents = "none";

    /*
     * Pane titik banjir dan longsor berada paling depan.
     */
    map.createPane("eventPane");
    map.getPane("eventPane").style.zIndex = "430";

    /*
     * Basemap tetap menggunakan OpenTopoMap.
     */
    L.tileLayer(
        "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
        {
            attribution: "Map data © OpenStreetMap contributors",
            maxZoom: 17
        }
    ).addTo(map);

    /*
     * Layer peta.
     */
    const idwLayer = L.featureGroup();
    const impactLayer = L.featureGroup();
    const longsorLayer = L.featureGroup();
    const banjirLayer = L.featureGroup();

    let dataLongsor = [];
    let dataBanjir = [];

    let appliedFilter = {
        ...DEFAULT_FILTER
    };

    /*
     * Referensi elemen filter.
     */
    const filterBackdrop =
        document.getElementById("filterBackdrop");

    const filterPanel =
        document.getElementById("mapFilterPanel");

    const filterForm =
        document.getElementById("mapFilterForm");

    const closeFilterIcon =
        document.getElementById("closeFilterIcon");

    const closeFilterButton =
        document.getElementById("closeFilterButton");

    const resetFilterButton =
        document.getElementById("resetFilterButton");

    const filterError =
        document.getElementById("filterError");

    const tanggalAwalInput =
        document.getElementById("tanggalAwal");

    const tanggalAkhirInput =
        document.getElementById("tanggalAkhir");

    const provFilter =
        document.getElementById("provinsiFilter");

    const cbLongsor =
        document.getElementById("cbLongsor");

    const cbBanjir =
        document.getElementById("cbBanjir");

    const cbDampak =
        document.getElementById("cbDampak");

    const cbIDW =
        document.getElementById("cbIDW");

    const legendaIDW =
        document.getElementById("legendaIDW");

    const legendaDampak =
        document.getElementById("legendaDampak");

    /*
     * Referensi sidebar grafik.
     */
    const toggleSidebarBtn =
        document.getElementById("toggleSidebarBtn");

    const closeChartBtn =
        document.getElementById("closeChartBtn");

    const sidebar =
        document.getElementById("sidebar");

    function normalisasiText(value) {
        return String(value || "")
            .trim()
            .toLowerCase();
    }

    function parseKoordinat(value) {
        if (
            value === null ||
            value === undefined ||
            String(value).trim() === ""
        ) {
            return NaN;
        }

        const angka = Number(value);

        return Number.isFinite(angka)
            ? angka
            : NaN;
    }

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

        /*
         * Format YYYY-MM-DD.
         */
        let cocok = teks.match(
            /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/
        );

        if (cocok) {
            return buatTanggalLokal(
                cocok[1],
                cocok[2],
                cocok[3]
            );
        }

        /*
         * Format DD-MM-YYYY atau DD/MM/YYYY.
         */
        cocok = teks.match(
            /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/
        );

        if (cocok) {
            return buatTanggalLokal(
                cocok[3],
                cocok[2],
                cocok[1]
            );
        }

        const hasilBawaan = new Date(teks);

        return Number.isNaN(hasilBawaan.getTime())
            ? null
            : hasilBawaan;
    }

    function ambilTahunDariTanggal(tanggal) {
        const tanggalObjek = parseTanggal(tanggal);

        if (tanggalObjek) {
            return String(tanggalObjek.getFullYear());
        }

        const cocokTahun = String(tanggal || "")
            .match(/(19|20)\d{2}/);

        return cocokTahun
            ? cocokTahun[0]
            : null;
    }

    function ambilTahunItem(item) {
        return item.tahun
            ? String(item.tahun)
            : ambilTahunDariTanggal(item.tanggal);
    }

    /*
     * Memeriksa data berdasarkan filter provinsi dan tanggal.
     */
    function cocokDenganFilter(item) {
        const cocokProvinsi =
            appliedFilter.provinsi === "semua" ||
            normalisasiText(item.provinsi).includes(
                normalisasiText(appliedFilter.provinsi)
            );

        if (!cocokProvinsi) {
            return false;
        }

        const tanggalItem =
            parseTanggal(item.tanggal);

        const tanggalAwal =
            parseTanggal(appliedFilter.tanggalAwal);

        const tanggalAkhir =
            parseTanggal(appliedFilter.tanggalAkhir);

        if (!tanggalItem) {
            return false;
        }

        if (
            tanggalAwal &&
            tanggalItem < tanggalAwal
        ) {
            return false;
        }

        if (
            tanggalAkhir &&
            tanggalItem > tanggalAkhir
        ) {
            return false;
        }

        return true;
    }

    function tampilkanKesalahan(pesan) {
        if (!filterError) {
            alert(pesan);
            return;
        }

        filterError.textContent = pesan;
        filterError.hidden = false;
    }

    function hapusKesalahan() {
        if (!filterError) {
            return;
        }

        filterError.textContent = "";
        filterError.hidden = true;
    }

    function sinkronkanFormDenganFilter() {
        tanggalAwalInput.value =
            appliedFilter.tanggalAwal;

        tanggalAkhirInput.value =
            appliedFilter.tanggalAkhir;

        provFilter.value =
            appliedFilter.provinsi;

        cbLongsor.checked =
            appliedFilter.longsor;

        cbBanjir.checked =
            appliedFilter.banjir;

        cbDampak.checked =
            appliedFilter.dampak;

        cbIDW.checked =
            appliedFilter.idw;
    }

    function bukaFilter() {
        sinkronkanFormDenganFilter();
        hapusKesalahan();

        filterBackdrop.classList.add("active");

        filterBackdrop.setAttribute(
            "aria-hidden",
            "false"
        );

        window.setTimeout(function () {
            tanggalAwalInput.focus();
        }, 50);
    }

    function tutupFilter() {
        filterBackdrop.classList.remove("active");

        filterBackdrop.setAttribute(
            "aria-hidden",
            "true"
        );

        hapusKesalahan();
    }

    /*
     * Tombol Filter pada kontrol Leaflet.
     */
    const filterControl = L.control({
        position: "topright"
    });

    filterControl.onAdd = function () {
        const container = L.DomUtil.create(
            "div",
            "leaflet-control leaflet-control-filter"
        );

        const button = L.DomUtil.create(
            "button",
            "leaflet-filter-button",
            container
        );

        button.type = "button";
        button.id = "leafletFilterButton";

        button.setAttribute(
            "aria-label",
            "Buka filter peta"
        );

        button.innerHTML = `
            <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
            >
                <path
                    d="M4.25 5.61A1 1 0 0 1 5.13 4h13.74a1 1 0 0 1 .78 1.63L14 12.58V18a1 1 0 0 1-.45.83l-3 2A1 1 0 0 1 9 20v-7.42L3.47 5.63a1 1 0 0 1 .78-1.62z"
                ></path>
            </svg>

            <span>Filter</span>
        `;

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);

        L.DomEvent.on(
            button,
            "click",
            function (event) {
                L.DomEvent.stop(event);
                bukaFilter();
            }
        );

        return container;
    };

    filterControl.addTo(map);

    /*
     * Membuat interpolasi IDW hujan harian.
     */
    function renderIDW(data) {
        idwLayer.clearLayers();

        const points = [];

        data.forEach(function (item) {
            if (!cocokDenganFilter(item)) {
                return;
            }

            const hujanHarian =
                Number(item.hujan_harian);

            const lat =
                parseKoordinat(item.latitude);

            const lon =
                parseKoordinat(item.longitude);

            if (
                !Number.isFinite(hujanHarian) ||
                hujanHarian < 0 ||
                !Number.isFinite(lat) ||
                !Number.isFinite(lon)
            ) {
                return;
            }

            points.push(
                turf.point(
                    [lon, lat],
                    {
                        hujan: hujanHarian
                    }
                )
            );
        });

        if (points.length < 3) {
            return;
        }

        const pointCollection =
            turf.featureCollection(points);

        const grid = turf.interpolate(
            pointCollection,
            50,
            {
                gridType: "square",
                property: "hujan",
                units: "kilometers",
                weight: 2
            }
        );

        function getColor(nilai) {
            if (nilai > 100) {
                return "#ff0000";
            }

            if (nilai > 50) {
                return "#ffa500";
            }

            if (nilai > 20) {
                return "#ffff00";
            }

            if (nilai >= 5) {
                return "#00ff00";
            }

            return "#00ffff";
        }

        L.geoJSON(
            grid,
            {
                pane: "idwPane",

                style: function (feature) {
                    return {
                        fillColor: getColor(
                            feature.properties.hujan
                        ),
                        fillOpacity: 0.55,
                        weight: 0
                    };
                },

                interactive: false
            }
        ).addTo(idwLayer);
    }

    /*
     * Membuat popup titik kejadian.
     */
    function buatPopup(item, tipe) {
        const tahunItem =
            ambilTahunItem(item);

        const lokasiName =
            item.nama_stasiun ||
            item.nama_lokasi ||
            "Data";

        if (tipe === "longsor") {
            let popup =
                `<b>${lokasiName}</b>`;

            if (item.provinsi) {
                popup +=
                    `<br>Provinsi: ${item.provinsi}`;
            }

            if (item.tanggal) {
                popup +=
                    `<br>Tanggal: ${item.tanggal}`;
            }

            if (tahunItem) {
                popup +=
                    `<br>Tahun: ${tahunItem}`;
            }

            if (item.kode) {
                popup +=
                    `<br>Kode: ${item.kode}`;
            }

            if (item.region) {
                popup +=
                    `<br>Region Iklim: ${String(item.region).toUpperCase()}`;
            }

            if (item.durasi_anteseden != null) {
                popup +=
                    `<br>Durasi Anteseden: ${item.durasi_anteseden} hari`;
            }

            if (item.hujan_anteseden != null) {
                popup +=
                    `<br>Hujan Anteseden: ${item.hujan_anteseden} mm`;
            }

            if (
                item.intensitas_anteseden != null
            ) {
                popup +=
                    `<br>Intensitas Anteseden: ${item.intensitas_anteseden} mm/hari`;
            }

            if (item.durasi_kritis != null) {
                popup +=
                    `<br>Durasi Kritis: ${item.durasi_kritis} hari`;
            }

            if (
                item.intensitas_kritis != null
            ) {
                popup +=
                    `<br>Intensitas Kritis: ${item.intensitas_kritis} mm/hari`;
            }

            if (
                item.kumulatif_3_hari != null
            ) {
                popup +=
                    `<br>Kumulatif 3 Hari: ${item.kumulatif_3_hari} mm`;
            }

            if (
                item.kumulatif_5_hari != null
            ) {
                popup +=
                    `<br>Kumulatif 5 Hari: ${item.kumulatif_5_hari} mm`;
            }

            if (
                item.kumulatif_10_hari != null
            ) {
                popup +=
                    `<br>Kumulatif 10 Hari: ${item.kumulatif_10_hari} mm`;
            }

            if (
                item.kumulatif_15_hari != null
            ) {
                popup +=
                    `<br>Kumulatif 15 Hari: ${item.kumulatif_15_hari} mm`;
            }

            return popup;
        }

        let leftCol = `
            <div
                style="
                    flex: 1;
                    min-width: 200px;
                    padding-right: 15px;
                "
            >
                <b
                    style="
                        display: block;
                        margin-bottom: 8px;
                        padding-bottom: 5px;
                        border-bottom: 1px solid #eeeeee;
                        color: #000000;
                        font-size: 14px;
                    "
                >
                    ${lokasiName}
                </b>
        `;

        if (item.provinsi) {
            leftCol += `
                <b style="font-size:12px;">
                    Provinsi:
                </b>

                <span style="font-size:12px;">
                    ${item.provinsi}
                </span>
                <br>
            `;
        }

        if (item.tanggal) {
            leftCol += `
                <b style="font-size:12px;">
                    Tanggal:
                </b>

                <span style="font-size:12px;">
                    ${item.tanggal}
                </span>
                <br>
            `;
        }

        if (tahunItem) {
            leftCol += `
                <b style="font-size:12px;">
                    Tahun:
                </b>

                <span style="font-size:12px;">
                    ${tahunItem}
                </span>
                <br>
            `;
        }

        if (item.kode) {
            leftCol += `
                <b style="font-size:12px;">
                    Kode:
                </b>

                <span style="font-size:12px;">
                    ${item.kode}
                </span>
                <br>
            `;
        }

        if (
            item.anteseden_efektif != null
        ) {
            leftCol += `
                <b style="font-size:12px;">
                    Anteseden Efektif:
                </b>

                <span style="font-size:12px;">
                    ${item.anteseden_efektif} mm
                </span>
                <br>
            `;
        }

        if (item.hujan_harian != null) {
            leftCol += `
                <b style="font-size:12px;">
                    Hujan Harian:
                </b>

                <span style="font-size:12px;">
                    ${item.hujan_harian} mm
                </span>
                <br>
            `;
        }

        if (item.rumah_rusak != null) {
            leftCol += `
                <b style="font-size:12px;">
                    Rumah Rusak:
                </b>

                <span style="font-size:12px;">
                    ${item.rumah_rusak}
                </span>
                <br>
            `;
        }

        if (item.meninggal != null) {
            leftCol += `
                <b style="font-size:12px;">
                    Meninggal:
                </b>

                <span style="font-size:12px;">
                    ${item.meninggal}
                </span>
                <br>
            `;
        }

        leftCol += "</div>";

        let rightCol = `
            <div
                style="
                    flex: 1;
                    width: 220px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    border-left: 1px solid #cccccc;
                    padding-left: 15px;
                "
            >
        `;

        if (item.foto) {
            rightCol += `
                <img
                    src="${item.foto}"
                    alt="Foto Kejadian"
                    style="
                        width: 100%;
                        height: 140px;
                        margin-bottom: 8px;
                        border-radius: 5px;
                        object-fit: cover;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                    "
                >
            `;
        } else {
            rightCol += `
                <div
                    style="
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        width: 100%;
                        height: 140px;
                        margin-bottom: 8px;
                        border: 1px solid #dddddd;
                        border-radius: 5px;
                        background: #f8f9fa;
                    "
                >
                    <span
                        style="
                            color: #aaaaaa;
                            font-size: 11px;
                            text-align: center;
                        "
                    >
                        Belum ada foto
                        <br>
                        dari folder
                    </span>
                </div>
            `;
        }

        rightCol += `
            <input
                type="text"
                id="urlFoto_${item.kode}"
                placeholder="Path: foto_banjir/file.jpg"
                style="
                    width: 100%;
                    margin-bottom: 5px;
                    padding: 5px;
                    border: 1px solid #cccccc;
                    border-radius: 3px;
                    box-sizing: border-box;
                    font-size: 11px;
                "
            >

            <button
                onclick="simpanUrlFoto('${item.kode}')"
                style="
                    width: 100%;
                    padding: 6px;
                    border: 0;
                    border-radius: 3px;
                    background: #28a745;
                    color: #ffffff;
                    font-size: 11px;
                    font-weight: bold;
                    cursor: pointer;
                "
            >
                Tampilkan Foto
            </button>
        </div>
        `;

        return `
            <div
                style="
                    display: flex;
                    flex-direction: row;
                    align-items: stretch;
                    width: 100%;
                    font-family: 'Poppins', sans-serif;
                "
            >
                ${leftCol}
                ${rightCol}
            </div>
        `;
    }

    /*
     * Radius peta dampak berdasarkan jumlah rumah rusak.
     */
    function hitungRadiusKerusakan(
        nilaiKerusakan
    ) {
        const nilai =
            Number(nilaiKerusakan);

        if (
            !Number.isFinite(nilai) ||
            nilai <= 0
        ) {
            return null;
        }

        if (nilai < 10) {
            return 8;
        }

        if (nilai <= 50) {
            return 14;
        }

        if (nilai <= 100) {
            return 22;
        }

        return 30;
    }

    /*
     * Titik banjir dan longsor memakai ukuran sama.
     */
    function buatMarkerKejadian(
        item,
        warna,
        tipe
    ) {
        const lat =
            parseKoordinat(item.latitude);

        const lon =
            parseKoordinat(item.longitude);

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon)
        ) {
            return null;
        }

        const marker = L.circleMarker(
            [lat, lon],
            {
                pane: "eventPane",
                radius: 4,
                color: warna,
                fillColor: warna,
                fillOpacity: 0.9,
                opacity: 1,
                weight: 1
            }
        );

        const popupOptions =
            tipe === "banjir"
                ? {
                    maxWidth: 500,
                    minWidth: 460
                }
                : {};

        marker.bindPopup(
            buatPopup(item, tipe),
            popupOptions
        );

        return marker;
    }

    /*
     * Lingkaran merah transparan khusus peta dampak.
     */
    function buatMarkerDampak(item) {
        const lat =
            parseKoordinat(item.latitude);

        const lon =
            parseKoordinat(item.longitude);

        const radius =
            hitungRadiusKerusakan(
                item.rumah_rusak
            );

        if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            radius === null
        ) {
            return null;
        }

        return L.circleMarker(
            [lat, lon],
            {
                pane: "impactPane",
                radius: radius,
                color: "#dc2626",
                fillColor: "#ff0000",
                fillOpacity: 0.28,
                opacity: 0.85,
                weight: 1.5,
                interactive: false
            }
        );
    }

    function renderLayerKejadian(
        data,
        layerGroup,
        warna,
        tipe
    ) {
        layerGroup.clearLayers();

        data.forEach(function (item) {
            if (!cocokDenganFilter(item)) {
                return;
            }

            const marker =
                buatMarkerKejadian(
                    item,
                    warna,
                    tipe
                );

            if (marker) {
                layerGroup.addLayer(marker);
            }
        });
    }

    function renderLayerDampak(data) {
        impactLayer.clearLayers();

        data.forEach(function (item) {
            if (!cocokDenganFilter(item)) {
                return;
            }

            const marker =
                buatMarkerDampak(item);

            if (marker) {
                impactLayer.addLayer(marker);
            }
        });
    }

    function hapusLayerDariMap(
        layerGroup
    ) {
        if (map.hasLayer(layerGroup)) {
            map.removeLayer(layerGroup);
        }

        layerGroup.clearLayers();
    }

    function perbaruiLabelTombolFilter() {
        const button =
            document.getElementById(
                "leafletFilterButton"
            );

        if (!button) {
            return;
        }

        let jumlahAktif = 0;

        if (
            appliedFilter.provinsi !==
            DEFAULT_FILTER.provinsi
        ) {
            jumlahAktif += 1;
        }

        if (
            appliedFilter.tanggalAwal !==
                DEFAULT_FILTER.tanggalAwal ||
            appliedFilter.tanggalAkhir !==
                DEFAULT_FILTER.tanggalAkhir
        ) {
            jumlahAktif += 1;
        }

        if (
            appliedFilter.longsor !==
                DEFAULT_FILTER.longsor ||
            appliedFilter.banjir !==
                DEFAULT_FILTER.banjir ||
            appliedFilter.dampak !==
                DEFAULT_FILTER.dampak ||
            appliedFilter.idw !==
                DEFAULT_FILTER.idw
        ) {
            jumlahAktif += 1;
        }

        const label =
            jumlahAktif > 0
                ? `Filter (${jumlahAktif})`
                : "Filter";

        const labelElement =
            button.querySelector("span");

        if (labelElement) {
            labelElement.textContent =
                label;
        }
    }

    /*
     * Menerapkan seluruh filter dan layer.
     */
    function terapkanFilter() {
        hapusLayerDariMap(idwLayer);
        hapusLayerDariMap(impactLayer);
        hapusLayerDariMap(longsorLayer);
        hapusLayerDariMap(banjirLayer);

        /*
         * IDW berada paling belakang.
         */
        if (appliedFilter.idw) {
            renderIDW(dataBanjir);

            if (
                idwLayer.getLayers().length > 0
            ) {
                map.addLayer(idwLayer);
            }

            legendaIDW.hidden = false;
        } else {
            legendaIDW.hidden = true;
        }

        /*
         * Lingkaran peta dampak.
         */
        if (appliedFilter.dampak) {
            renderLayerDampak(dataBanjir);

            if (
                impactLayer.getLayers().length > 0
            ) {
                map.addLayer(impactLayer);
            }

            legendaDampak.hidden = false;
        } else {
            legendaDampak.hidden = true;
        }

        /*
         * Titik banjir kecil.
         */
        if (appliedFilter.banjir) {
            renderLayerKejadian(
                dataBanjir,
                banjirLayer,
                "#ef1b1b",
                "banjir"
            );

            if (
                banjirLayer.getLayers().length > 0
            ) {
                map.addLayer(banjirLayer);
            }
        }

        /*
         * Titik longsor kecil.
         */
        if (appliedFilter.longsor) {
            renderLayerKejadian(
                dataLongsor,
                longsorLayer,
                "#1737e8",
                "longsor"
            );

            if (
                longsorLayer.getLayers().length > 0
            ) {
                map.addLayer(longsorLayer);
            }
        }

        perbaruiLabelTombolFilter();

        window.dispatchEvent(
            new CustomEvent(
                "mapFilterChanged",
                {
                    detail: {
                        ...appliedFilter
                    }
                }
            )
        );
    }

    /*
     * Tombol Filter.
     */
    filterForm.addEventListener(
        "submit",
        function (event) {
            event.preventDefault();
            hapusKesalahan();

            const tanggalAwal =
                parseTanggal(
                    tanggalAwalInput.value
                );

            const tanggalAkhir =
                parseTanggal(
                    tanggalAkhirInput.value
                );

            if (!tanggalAwal) {
                tampilkanKesalahan(
                    "Silakan pilih tanggal awal yang valid."
                );

                tanggalAwalInput.focus();
                return;
            }

            if (!tanggalAkhir) {
                tampilkanKesalahan(
                    "Silakan pilih tanggal akhir yang valid."
                );

                tanggalAkhirInput.focus();
                return;
            }

            if (tanggalAwal > tanggalAkhir) {
                tampilkanKesalahan(
                    "Tanggal awal tidak boleh melebihi tanggal akhir."
                );

                tanggalAwalInput.focus();
                return;
            }

            if (
                !cbLongsor.checked &&
                !cbBanjir.checked &&
                !cbDampak.checked &&
                !cbIDW.checked
            ) {
                tampilkanKesalahan(
                    "Pilih minimal satu jenis data untuk ditampilkan."
                );

                return;
            }

            appliedFilter = {
                tanggalAwal:
                    tanggalAwalInput.value,

                tanggalAkhir:
                    tanggalAkhirInput.value,

                provinsi:
                    provFilter.value,

                longsor:
                    cbLongsor.checked,

                banjir:
                    cbBanjir.checked,

                dampak:
                    cbDampak.checked,

                idw:
                    cbIDW.checked
            };

            terapkanFilter();
            tutupFilter();
        }
    );

    /*
     * Tombol Reset.
     */
    resetFilterButton.addEventListener(
        "click",
        function () {
            appliedFilter = {
                ...DEFAULT_FILTER
            };

            sinkronkanFormDenganFilter();
            hapusKesalahan();
            terapkanFilter();
        }
    );

    closeFilterIcon.addEventListener(
        "click",
        tutupFilter
    );

    closeFilterButton.addEventListener(
        "click",
        tutupFilter
    );

    filterBackdrop.addEventListener(
        "click",
        function (event) {
            if (
                event.target ===
                filterBackdrop
            ) {
                tutupFilter();
            }
        }
    );

    filterPanel.addEventListener(
        "click",
        function (event) {
            event.stopPropagation();
        }
    );

    document.addEventListener(
        "keydown",
        function (event) {
            if (
                event.key === "Escape" &&
                filterBackdrop.classList
                    .contains("active")
            ) {
                tutupFilter();
            }
        }
    );

    /*
     * Kontrol grafik.
     */
    function bukaGrafik() {
        sidebar.classList.remove("closed");
        sidebar.classList.add("open");

        sidebar.setAttribute(
            "aria-hidden",
            "false"
        );

        toggleSidebarBtn.hidden = true;

        window.setTimeout(function () {
            window.dispatchEvent(
                new Event("resize")
            );
        }, 220);
    }

    function tutupGrafik() {
        sidebar.classList.remove("open");
        sidebar.classList.add("closed");

        sidebar.setAttribute(
            "aria-hidden",
            "true"
        );

        toggleSidebarBtn.hidden = false;
    }

    toggleSidebarBtn.addEventListener(
        "click",
        bukaGrafik
    );

    closeChartBtn.addEventListener(
        "click",
        tutupGrafik
    );

    /*
     * Digunakan chart.js untuk membaca filter aktif.
     */
    window.getAppliedMapFilters =
        function () {
            return {
                ...appliedFilter
            };
        };

    /*
     * Mengambil data longsor dan banjir.
     */
    Promise.all([
        fetch(
            "get_data.php?v=" +
            Date.now()
        ).then(function (response) {
            if (!response.ok) {
                throw new Error(
                    `get_data.php HTTP ${response.status}`
                );
            }

            return response.json();
        }),

        fetch(
            "get_data_banjir.php?v=" +
            Date.now()
        ).then(function (response) {
            if (!response.ok) {
                throw new Error(
                    `get_data_banjir.php HTTP ${response.status}`
                );
            }

            return response.json();
        })
    ])
        .then(function (hasil) {
            const longsor = hasil[0];
            const banjir = hasil[1];

            dataLongsor =
                Array.isArray(longsor)
                    ? longsor
                    : [];

            dataBanjir =
                Array.isArray(banjir)
                    ? banjir
                    : [];

            terapkanFilter();
        })
        .catch(function (error) {
            console.error(
                "Gagal memuat data peta:",
                error
            );

            alert(
                "Data peta gagal dimuat. Periksa koneksi database dan file PHP API."
            );
        });
});

/*
 * Menyimpan path foto kejadian banjir.
 */
window.simpanUrlFoto = function (kode) {
    const inputElemen =
        document.getElementById(
            `urlFoto_${kode}`
        );

    if (!inputElemen) {
        return;
    }

    const urlFoto =
        inputElemen.value.trim();

    if (!urlFoto) {
        alert(
            "Harap masukkan lokasi folder. Contoh: foto_banjir/semarang.jpg"
        );

        return;
    }

    fetch(
        "simpan_foto.php",
        {
            method: "POST",

            headers: {
                "Content-Type":
                    "application/x-www-form-urlencoded"
            },

            body:
                `kode=${encodeURIComponent(kode)}` +
                `&foto=${encodeURIComponent(urlFoto)}`
        }
    )
        .then(function (response) {
            return response.json();
        })
        .then(function (data) {
            if (data.status === "success") {
                location.reload();
                return;
            }

            alert(
                "Gagal menyimpan foto: " +
                data.message
            );
        })
        .catch(function (error) {
            console.error(
                "Error:",
                error
            );

            alert(
                "Terjadi kesalahan koneksi saat menyimpan foto."
            );
        });
};