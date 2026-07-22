document.addEventListener("DOMContentLoaded", function () {
    const el = {
        toggle:
            document.getElementById(
                "toggleFloodSidebarBtn"
            ),

        close:
            document.getElementById(
                "closeFloodChartBtn"
            ),

        sidebar:
            document.getElementById(
                "floodSidebar"
            ),

        frequencyCanvas:
            document.getElementById(
                "floodFrequencyChart"
            ),

        scatterCanvas:
            document.getElementById(
                "floodScatterChart"
            ),

        frequencyCard:
            document.getElementById(
                "floodFrequencyCard"
            ),

        scatterCard:
            document.getElementById(
                "floodScatterCard"
            ),

        chartType:
            document.getElementById(
                "floodChartType"
            ),

        info:
            document.getElementById(
                "floodFilterInfo"
            ),

        normalSidebar:
            document.getElementById(
                "sidebar"
            ),

        normalToggle:
            document.getElementById(
                "toggleSidebarBtn"
            )
    };

    const required = [
        "toggle",
        "close",
        "sidebar",
        "frequencyCanvas",
        "scatterCanvas",
        "frequencyCard",
        "scatterCard",
        "chartType",
        "info"
    ];

    const elemenTidakLengkap =
        required.some(function (key) {
            return !el[key];
        });

    if (elemenTidakLengkap) {
        console.error(
            "Elemen Kurva Banjir tidak lengkap."
        );

        return;
    }

    let dataBanjir = [];

    let frequencyChart = null;
    let scatterChart = null;

    let jenisGrafikAktif =
        "frequency";

    function normalisasi(value) {
        return String(value || "")
            .trim()
            .toLowerCase();
    }

    function parseAngka(value) {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return NaN;
        }

        const angka = Number(
            String(value)
                .replace(",", ".")
                .trim()
        );

        return Number.isFinite(angka)
            ? angka
            : NaN;
    }

    function buatTanggal(
        tahun,
        bulan,
        hari
    ) {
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
            tanggal.getFullYear() !==
                Number(tahun) ||
            tanggal.getMonth() !==
                Number(bulan) - 1 ||
            tanggal.getDate() !==
                Number(hari)
        ) {
            return null;
        }

        return tanggal;
    }

    function parseTanggal(value) {
        if (!value) {
            return null;
        }

        const teks =
            String(value).trim();

        let cocok = teks.match(
            /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/
        );

        if (cocok) {
            return buatTanggal(
                cocok[1],
                cocok[2],
                cocok[3]
            );
        }

        cocok = teks.match(
            /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/
        );

        if (cocok) {
            return buatTanggal(
                cocok[3],
                cocok[2],
                cocok[1]
            );
        }

        const tanggal =
            new Date(teks);

        return Number.isNaN(
            tanggal.getTime()
        )
            ? null
            : tanggal;
    }

    function formatProvinsi(value) {
        const teks = String(value || "")
            .trim()
            .replace(/\s+/g, " ");

        if (!teks) {
            return "Tidak Diketahui";
        }

        return teks
            .toLowerCase()
            .replace(
                /\b\w/g,
                function (huruf) {
                    return huruf.toUpperCase();
                }
            );
    }

    /*
     * Mengambil filter dari tombol Filter Peta
     * berwarna ungu.
     */
    function ambilFilterPeta() {
        if (
            typeof window
                .getAppliedMapFilters ===
            "function"
        ) {
            return window
                .getAppliedMapFilters();
        }

        return {
            provinsi: "semua",
            tanggalAwal: "",
            tanggalAkhir: ""
        };
    }

    function cocokDenganFilterPeta(
        item
    ) {
        const filterPeta =
            ambilFilterPeta();

        const provinsiItem =
            normalisasi(
                formatProvinsi(
                    item.provinsi
                )
            );

        const provinsiFilter =
            normalisasi(
                filterPeta.provinsi
            );

        if (
            filterPeta.provinsi &&
            filterPeta.provinsi !==
                "semua" &&
            !provinsiItem.includes(
                provinsiFilter
            )
        ) {
            return false;
        }

        const tanggalItem =
            parseTanggal(
                item.tanggal
            );

        const tanggalAwal =
            parseTanggal(
                filterPeta.tanggalAwal
            );

        const tanggalAkhir =
            parseTanggal(
                filterPeta.tanggalAkhir
            );

        if (
            (tanggalAwal ||
                tanggalAkhir) &&
            !tanggalItem
        ) {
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

    function ambilDataTerfilter() {
        return dataBanjir.filter(
            cocokDenganFilterPeta
        );
    }

    function formatTanggalFilter(
        value
    ) {
        const tanggal =
            parseTanggal(value);

        if (!tanggal) {
            return "Semua tanggal";
        }

        return tanggal
            .toLocaleDateString(
                "id-ID",
                {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric"
                }
            );
    }

    function buatWarna(
        index,
        total
    ) {
        const hue = Math.round(
            (
                index * 360
            ) /
            Math.max(total, 1)
        );

        return {
            background:
                `hsla(${hue}, 70%, 68%, 0.78)`,

            border:
                `hsl(${hue}, 55%, 38%)`
        };
    }

    function renderFrequency(data) {
        const jumlah =
            new Map();

        data.forEach(function (item) {
            const nama =
                formatProvinsi(
                    item.provinsi
                );

            const key =
                normalisasi(nama);

            if (!jumlah.has(key)) {
                jumlah.set(
                    key,
                    {
                        label: nama,
                        jumlah: 0
                    }
                );
            }

            jumlah.get(key).jumlah += 1;
        });

        const hasil =
            Array.from(
                jumlah.values()
            ).sort(function (a, b) {
                return a.label.localeCompare(
                    b.label,
                    "id"
                );
            });

        if (frequencyChart) {
            frequencyChart.destroy();
        }

        frequencyChart = new Chart(
            el.frequencyCanvas.getContext(
                "2d"
            ),
            {
                type: "bar",

                data: {
                    labels:
                        hasil.map(
                            function (item) {
                                return item.label;
                            }
                        ),

                    datasets: [
                        {
                            label:
                                "Total Kejadian",

                            data:
                                hasil.map(
                                    function (
                                        item
                                    ) {
                                        return item
                                            .jumlah;
                                    }
                                ),

                            backgroundColor:
                                "rgba(45, 107, 153, 0.78)",

                            borderColor:
                                "rgba(31, 78, 121, 1)",

                            borderWidth: 1,
                            maxBarThickness: 55
                        }
                    ]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio:
                        false,

                    animation: {
                        duration: 400
                    },

                    scales: {
                        x: {
                            title: {
                                display: true,
                                text: "Wilayah",

                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            },

                            ticks: {
                                autoSkip: false,
                                maxRotation: 45,
                                minRotation: 25
                            }
                        },

                        y: {
                            beginAtZero: true,

                            title: {
                                display: true,

                                text:
                                    "Total Kejadian",

                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            },

                            ticks: {
                                precision: 0,
                                stepSize: 1
                            }
                        }
                    },

                    plugins: {
                        legend: {
                            display: false
                        },

                        tooltip: {
                            callbacks: {
                                label:
                                    function (
                                        context
                                    ) {
                                        return (
                                            "Total kejadian: " +
                                            context
                                                .parsed
                                                .y
                                        );
                                    }
                            }
                        }
                    }
                }
            }
        );
    }

    function renderScatter(data) {
        const kelompok =
            new Map();

        data.forEach(function (item) {
            const x =
                parseAngka(
                    item.anteseden_efektif
                );

            const y =
                parseAngka(
                    item.hujan_harian
                );

            if (
                !Number.isFinite(x) ||
                !Number.isFinite(y)
            ) {
                return;
            }

            const nama =
                formatProvinsi(
                    item.provinsi
                );

            const key =
                normalisasi(nama);

            if (!kelompok.has(key)) {
                kelompok.set(
                    key,
                    {
                        label: nama,
                        data: []
                    }
                );
            }

            kelompok.get(key).data.push({
                x: x,
                y: y,

                tanggal:
                    item.tanggal || "",

                lokasi:
                    item.nama_lokasi ||
                    item.nama_stasiun ||
                    ""
            });
        });

        const daftar =
            Array.from(
                kelompok.values()
            ).sort(function (a, b) {
                return a.label.localeCompare(
                    b.label,
                    "id"
                );
            });

        const datasets =
            daftar.map(
                function (
                    item,
                    index
                ) {
                    const warna =
                        buatWarna(
                            index,
                            daftar.length
                        );

                    return {
                        label:
                            item.label,

                        data:
                            item.data,

                        backgroundColor:
                            warna.background,

                        borderColor:
                            warna.border,

                        borderWidth: 1,

                        pointRadius: 5,

                        pointHoverRadius: 7
                    };
                }
            );

        if (scatterChart) {
            scatterChart.destroy();
        }

        scatterChart = new Chart(
            el.scatterCanvas.getContext(
                "2d"
            ),
            {
                type: "scatter",

                data: {
                    datasets: datasets
                },

                options: {
                    responsive: true,
                    maintainAspectRatio:
                        false,

                    animation: {
                        duration: 400
                    },

                    interaction: {
                        mode: "nearest",
                        intersect: true
                    },

                    scales: {
                        x: {
                            beginAtZero: true,

                            title: {
                                display: true,

                                text:
                                    "Hujan Anteseden Efektif (mm/hari)",

                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            }
                        },

                        y: {
                            beginAtZero: true,

                            title: {
                                display: true,

                                text:
                                    "Hujan Harian (mm/hari)",

                                font: {
                                    size: 13,
                                    weight: "bold"
                                }
                            }
                        }
                    },

                    plugins: {
                        legend: {
                            display: true,
                            position: "right",

                            labels: {
                                usePointStyle:
                                    true,

                                pointStyle:
                                    "circle",

                                boxWidth: 9,
                                boxHeight: 9,

                                font: {
                                    size: 10
                                }
                            }
                        },

                        tooltip: {
                            callbacks: {
                                title:
                                    function (
                                        items
                                    ) {
                                        if (
                                            !items.length
                                        ) {
                                            return "";
                                        }

                                        const raw =
                                            items[0]
                                                .raw;

                                        return (
                                            raw.lokasi ||
                                            items[0]
                                                .dataset
                                                .label
                                        );
                                    },

                                label:
                                    function (
                                        context
                                    ) {
                                        const raw =
                                            context.raw;

                                        return [
                                            `Provinsi: ${context.dataset.label}`,

                                            `Anteseden efektif: ${context.parsed.x.toFixed(2)} mm/hari`,

                                            `Hujan harian: ${context.parsed.y.toFixed(2)} mm/hari`,

                                            raw.tanggal
                                                ? `Tanggal: ${raw.tanggal}`
                                                : ""
                                        ].filter(
                                            Boolean
                                        );
                                    }
                            }
                        }
                    }
                }
            }
        );
    }

    function tampilkanInformasiFilter(
        jumlahData
    ) {
        const filterPeta =
            ambilFilterPeta();

        const namaProvinsi =
            filterPeta.provinsi ===
                "semua" ||
            !filterPeta.provinsi
                ? "Semua Provinsi"
                : filterPeta.provinsi;

        const tanggalAwal =
            formatTanggalFilter(
                filterPeta.tanggalAwal
            );

        const tanggalAkhir =
            formatTanggalFilter(
                filterPeta.tanggalAkhir
            );

        el.info.textContent =
            `${jumlahData} data ditampilkan · ` +
            `${namaProvinsi} · ` +
            `${tanggalAwal} sampai ${tanggalAkhir}`;
    }

    function tampilkanGrafik() {
        const data =
            ambilDataTerfilter();

        const frequencyActive =
            jenisGrafikAktif ===
            "frequency";

        el.frequencyCard.hidden =
            !frequencyActive;

        el.scatterCard.hidden =
            frequencyActive;

        el.frequencyCard
            .classList.toggle(
                "flood-chart-card-active",
                frequencyActive
            );

        el.scatterCard
            .classList.toggle(
                "flood-chart-card-active",
                !frequencyActive
            );

        if (frequencyActive) {
            renderFrequency(data);
        } else {
            renderScatter(data);
        }

        tampilkanInformasiFilter(
            data.length
        );

        window.setTimeout(
            function () {
                if (
                    frequencyActive &&
                    frequencyChart
                ) {
                    frequencyChart.resize();
                }

                if (
                    !frequencyActive &&
                    scatterChart
                ) {
                    scatterChart.resize();
                }
            },
            20
        );
    }

    function bukaPanel() {
        if (el.normalSidebar) {
            el.normalSidebar
                .classList.remove(
                    "open"
                );

            el.normalSidebar
                .classList.add(
                    "closed"
                );

            el.normalSidebar.setAttribute(
                "aria-hidden",
                "true"
            );
        }

        if (el.normalToggle) {
            el.normalToggle.hidden =
                false;
        }

        el.sidebar.classList.remove(
            "closed"
        );

        el.sidebar.classList.add(
            "open"
        );

        el.sidebar.setAttribute(
            "aria-hidden",
            "false"
        );

        el.toggle.hidden = true;

        tampilkanGrafik();
    }

    function tutupPanel() {
        el.sidebar.classList.remove(
            "open"
        );

        el.sidebar.classList.add(
            "closed"
        );

        el.sidebar.setAttribute(
            "aria-hidden",
            "true"
        );

        el.toggle.hidden = false;
    }

    el.chartType.addEventListener(
        "change",
        function () {
            jenisGrafikAktif =
                el.chartType.value;

            tampilkanGrafik();
        }
    );

    el.toggle.addEventListener(
        "click",
        bukaPanel
    );

    el.close.addEventListener(
        "click",
        tutupPanel
    );

    if (el.normalToggle) {
        el.normalToggle.addEventListener(
            "click",
            tutupPanel
        );
    }

    /*
     * Kurva Banjir otomatis diperbarui
     * ketika Filter Peta ungu diterapkan.
     */
    window.addEventListener(
        "mapFilterChanged",
        function () {
            if (
                el.sidebar.classList
                    .contains("open")
            ) {
                tampilkanGrafik();
            }
        }
    );

    fetch(
        "get_data_banjir.php?v=" +
        Date.now()
    )
        .then(function (response) {
            if (!response.ok) {
                throw new Error(
                    `get_data_banjir.php HTTP ${response.status}`
                );
            }

            return response.json();
        })
        .then(function (data) {
            dataBanjir =
                Array.isArray(data)
                    ? data
                    : [];

            tampilkanGrafik();
        })
        .catch(function (error) {
            console.error(
                "Gagal memuat Kurva Banjir:",
                error
            );

            el.info.textContent =
                "Data Kurva Banjir gagal dimuat.";
        });
});