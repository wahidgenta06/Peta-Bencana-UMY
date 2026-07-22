<?php

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

include "koneksi.php";


function normalisasi_header($text)
{
    $text = trim((string) $text);
    $text = preg_replace('/^\xEF\xBB\xBF/', '', $text);
    $text = strtolower($text);
    $text = str_replace(["(", ")", "/", "-", "."], " ", $text);
    $text = preg_replace('/[^a-z0-9]+/', '_', $text);
    $text = trim($text, "_");

    return $text;
}


function ambil_nilai($data, $alias)
{
    foreach ($alias as $nama) {
        $key = normalisasi_header($nama);

        if (isset($data[$key])) {
            return trim((string) $data[$key]);
        }
    }

    return "";
}


function angka_atau_null($value)
{
    $value = trim((string) $value);

    if ($value === "") {
        return null;
    }

    $value = str_replace(",", ".", $value);

    if (!is_numeric($value)) {
        return null;
    }

    return $value;
}


function angka_int_atau_null($value)
{
    $angka = angka_atau_null($value);

    if ($angka === null) {
        return null;
    }

    return (int) round((float) $angka);
}


function tanggal_mysql($value)
{
    $value = trim((string) $value);

    if ($value === "") {
        return null;
    }

    if (preg_match('/^\d{4}-\d{1,2}-\d{1,2}$/', $value)) {
        $pecah = explode("-", $value);

        $tahun = (int) $pecah[0];
        $bulan = (int) $pecah[1];
        $hari  = (int) $pecah[2];

        if (checkdate($bulan, $hari, $tahun)) {
            return sprintf("%04d-%02d-%02d", $tahun, $bulan, $hari);
        }
    }

    if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $value, $m)) {
        $a = (int) $m[1];
        $b = (int) $m[2];
        $y = (int) $m[3];

        if ($a > 12) {
            $hari = $a;
            $bulan = $b;
        } elseif ($b > 12) {
            $bulan = $a;
            $hari = $b;
        } else {
            $hari = $a;
            $bulan = $b;
        }

        if (checkdate($bulan, $hari, $y)) {
            return sprintf("%04d-%02d-%02d", $y, $bulan, $hari);
        }
    }

    return null;
}


function region_valid($value)
{
    $value = strtoupper(trim((string) $value));
    $value = str_replace("REGION", "", $value);
    $value = trim($value);

    if ($value === "A" || $value === "B" || $value === "C") {
        return $value;
    }

    return null;
}


function deteksi_delimiter($file)
{
    $sample = fgets($file);
    rewind($file);

    $daftar = [",", ";", "\t"];
    $delimiter_terbaik = ",";
    $jumlah_terbanyak = 0;

    foreach ($daftar as $delimiter) {
        $kolom = str_getcsv($sample, $delimiter);
        $jumlah = count($kolom);

        if ($jumlah > $jumlah_terbanyak) {
            $jumlah_terbanyak = $jumlah;
            $delimiter_terbaik = $delimiter;
        }
    }

    return $delimiter_terbaik;
}


function tampil_hasil($judul, $total_baris, $total_insert, $total_duplikat, $total_gagal)
{
    echo "
    <!DOCTYPE html>
    <html lang='id'>
    <head>
        <meta charset='UTF-8'>
        <title>Hasil Import CSV</title>

        <style>
            body {
                margin: 0;
                font-family: Arial, sans-serif;
                background: #eef2f7;
                color: #1f2937;
            }

            .box {
                max-width: 760px;
                margin: 60px auto;
                background: #ffffff;
                border-radius: 14px;
                box-shadow: 0 12px 35px rgba(15,23,42,.18);
                overflow: hidden;
            }

            .head {
                padding: 18px 22px;
                background: #168fe8;
                color: #ffffff;
            }

            .head h2 {
                margin: 0;
            }

            .body {
                padding: 22px;
            }

            .grid {
                display: grid;
                grid-template-columns: repeat(4,1fr);
                gap: 12px;
            }

            .card {
                padding: 14px;
                border-radius: 10px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                text-align: center;
            }

            .card strong {
                display: block;
                font-size: 24px;
                margin-bottom: 4px;
            }

            .success {
                background: #dcfce7;
            }

            .warning {
                background: #fef3c7;
            }

            .danger {
                background: #fee2e2;
            }

            .btn {
                display: inline-block;
                margin-top: 22px;
                margin-right: 8px;
                padding: 10px 16px;
                border-radius: 8px;
                color: white;
                text-decoration: none;
                font-weight: 600;
            }

            .btn-map {
                background: #5a12e8;
            }

            .btn-import {
                background: #64748b;
            }
        </style>
    </head>

    <body>

        <div class='box'>

            <div class='head'>
                <h2>$judul</h2>
            </div>

            <div class='body'>

                <div class='grid'>

                    <div class='card'>
                        <strong>$total_baris</strong>
                        <span>Total Baris</span>
                    </div>

                    <div class='card success'>
                        <strong>$total_insert</strong>
                        <span>Berhasil</span>
                    </div>

                    <div class='card warning'>
                        <strong>$total_duplikat</strong>
                        <span>Duplikat</span>
                    </div>

                    <div class='card danger'>
                        <strong>$total_gagal</strong>
                        <span>Gagal</span>
                    </div>

                </div>

                <a href='index.html' class='btn btn-map'>
                    Kembali ke Peta
                </a>

                <a href='import.html' class='btn btn-import'>
                    Import Lagi
                </a>

            </div>

        </div>

    </body>
    </html>
    ";
}


/*
 * Validasi file
 */
if (!isset($_FILES["file_csv"])) {
    die("File CSV tidak ditemukan.");
}

if ($_FILES["file_csv"]["error"] !== UPLOAD_ERR_OK) {
    die("Upload gagal.");
}

$jenis_data = isset($_POST["jenis_data"])
    ? strtolower(trim($_POST["jenis_data"]))
    : "";

if ($jenis_data !== "hujan" && $jenis_data !== "banjir") {
    die("Jenis data tidak valid.");
}

$nama_file = $_FILES["file_csv"]["name"];
$tmp_file  = $_FILES["file_csv"]["tmp_name"];

if (strtolower(pathinfo($nama_file, PATHINFO_EXTENSION)) !== "csv") {
    die("File harus berformat CSV.");
}

$handle = fopen($tmp_file, "r");

if (!$handle) {
    die("File CSV tidak dapat dibuka.");
}

$delimiter = deteksi_delimiter($handle);

$header = fgetcsv($handle, 0, $delimiter);

if (!$header) {
    die("Header CSV tidak ditemukan.");
}

$header_map = [];

foreach ($header as $index => $nama_kolom) {
    $header_map[$index] = normalisasi_header($nama_kolom);
}

$total_baris = 0;
$total_insert = 0;
$total_duplikat = 0;
$total_gagal = 0;


/*
 * ======================================================
 * IMPORT DATA Longsor
 * ======================================================
 */
if ($jenis_data === "hujan") {

    $sql_insert = "
        INSERT INTO data_hujan
        (
            tanggal,
            provinsi,
            kode,
            lokasi,
            koordinat,
            durasi_anteseden,
            hujan_anteseden,
            intensitas_anteseden,
            durasi_kritis,
            intensitas_kritis,
            kumulatif_3_hari,
            kumulatif_5_hari,
            kumulatif_10_hari,
            kumulatif_15_hari,
            Region
        )
        VALUES
        (
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?
        )
    ";

    $stmt_insert = $conn->prepare($sql_insert);

    $sql_check = "
        SELECT id
        FROM data_hujan
        WHERE tanggal = ?
          AND kode = ?
          AND lokasi = ?
        LIMIT 1
    ";

    $stmt_check = $conn->prepare($sql_check);

    while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {

        $total_baris++;

        $data = [];

        foreach ($header_map as $index => $nama_kolom) {
            $data[$nama_kolom] = isset($row[$index]) ? $row[$index] : "";
        }

        $tanggal = tanggal_mysql(
            ambil_nilai($data, ["tanggal"])
        );

        $provinsi = ambil_nilai(
            $data,
            ["provinsi"]
        );

        $kode = ambil_nilai(
            $data,
            ["kode"]
        );

        $lokasi = ambil_nilai(
            $data,
            ["lokasi"]
        );

        $koordinat = ambil_nilai(
            $data,
            ["koordinat", "Koordinat (W,S,E,N)"]
        );

        $durasi_anteseden = angka_atau_null(
            ambil_nilai($data, ["durasi_anteseden"])
        );

        $hujan_anteseden = angka_atau_null(
            ambil_nilai($data, ["hujan_anteseden"])
        );

        $intensitas_anteseden = angka_atau_null(
            ambil_nilai($data, ["intensitas_anteseden"])
        );

        $durasi_kritis = angka_atau_null(
            ambil_nilai($data, ["durasi_kritis"])
        );

        $intensitas_kritis = angka_atau_null(
            ambil_nilai($data, ["intensitas_kritis"])
        );

        $kumulatif_3_hari = angka_atau_null(
            ambil_nilai($data, ["kumulatif_3_hari"])
        );

        $kumulatif_5_hari = angka_atau_null(
            ambil_nilai($data, ["kumulatif_5_hari"])
        );

        $kumulatif_10_hari = angka_atau_null(
            ambil_nilai($data, ["kumulatif_10_hari"])
        );

        $kumulatif_15_hari = angka_atau_null(
            ambil_nilai($data, ["kumulatif_15_hari"])
        );

        $Region = region_valid(
            ambil_nilai($data, ["Region", "region"])
        );

        if (
            $tanggal === null ||
            $provinsi === "" ||
            $kode === "" ||
            $lokasi === "" ||
            $koordinat === "" ||
            $durasi_kritis === null ||
            $intensitas_kritis === null ||
            $Region === null
        ) {
            $total_gagal++;
            continue;
        }

        $stmt_check->bind_param(
            "sss",
            $tanggal,
            $kode,
            $lokasi
        );

        $stmt_check->execute();
        $stmt_check->store_result();

        if ($stmt_check->num_rows > 0) {
            $total_duplikat++;
            $stmt_check->free_result();
            continue;
        }

        $stmt_check->free_result();

        $stmt_insert->bind_param(
            "sssssssssssssss",
            $tanggal,
            $provinsi,
            $kode,
            $lokasi,
            $koordinat,
            $durasi_anteseden,
            $hujan_anteseden,
            $intensitas_anteseden,
            $durasi_kritis,
            $intensitas_kritis,
            $kumulatif_3_hari,
            $kumulatif_5_hari,
            $kumulatif_10_hari,
            $kumulatif_15_hari,
            $Region
        );

        try {
            $stmt_insert->execute();
            $total_insert++;
        } catch (Exception $e) {
            $total_gagal++;
        }
    }

    fclose($handle);

    tampil_hasil(
        "Hasil Import Data Hujan / Tanah Longsor",
        $total_baris,
        $total_insert,
        $total_duplikat,
        $total_gagal
    );

    exit;
}


/*
 * ======================================================
 * IMPORT DATA BANJIR
 * ======================================================
 */
if ($jenis_data === "banjir") {

    $sql_insert = "
        INSERT INTO data_banjir
        (
            tanggal,
            kode,
            koordinat,
            provinsi,
            kabupaten,
            lokasi,
            rumah_rusak,
            meninggal,
            anteseden_efektif,
            hujan_harian,
            link_dokumentasi,
            foto
        )
        VALUES
        (
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?
        )
    ";

    $stmt_insert = $conn->prepare($sql_insert);

    $sql_check = "
        SELECT id
        FROM data_banjir
        WHERE tanggal = ?
          AND kode = ?
          AND lokasi = ?
        LIMIT 1
    ";

    $stmt_check = $conn->prepare($sql_check);

    while (($row = fgetcsv($handle, 0, $delimiter)) !== false) {

        $total_baris++;

        $data = [];

        foreach ($header_map as $index => $nama_kolom) {
            $data[$nama_kolom] = isset($row[$index]) ? $row[$index] : "";
        }

        $tanggal = tanggal_mysql(
            ambil_nilai($data, ["tanggal"])
        );

        $kode = ambil_nilai(
            $data,
            ["kode"]
        );

        $koordinat = ambil_nilai(
            $data,
            ["koordinat", "Koordinat (W,S,E,N)"]
        );

        $provinsi = ambil_nilai(
            $data,
            ["provinsi"]
        );

        $kabupaten = ambil_nilai(
            $data,
            ["kabupaten", "kota"]
        );

        $lokasi = ambil_nilai(
            $data,
            ["lokasi"]
        );

        $rumah_rusak = angka_int_atau_null(
            ambil_nilai($data, ["rumah_rusak"])
        );

        $meninggal = angka_int_atau_null(
            ambil_nilai($data, ["meninggal"])
        );

        $anteseden_efektif = angka_atau_null(
            ambil_nilai($data, ["anteseden_efektif"])
        );

        $hujan_harian = angka_atau_null(
            ambil_nilai($data, ["hujan_harian"])
        );

        $link_dokumentasi = ambil_nilai(
            $data,
            ["link_dokumentasi"]
        );

        $foto = ambil_nilai(
            $data,
            ["foto"]
        );

        if (
            $tanggal === null ||
            $kode === "" ||
            $koordinat === "" ||
            $provinsi === ""
        ) {
            $total_gagal++;
            continue;
        }

        $stmt_check->bind_param(
            "sss",
            $tanggal,
            $kode,
            $lokasi
        );

        $stmt_check->execute();
        $stmt_check->store_result();

        if ($stmt_check->num_rows > 0) {
            $total_duplikat++;
            $stmt_check->free_result();
            continue;
        }

        $stmt_check->free_result();

        $stmt_insert->bind_param(
            "ssssssssssss",
            $tanggal,
            $kode,
            $koordinat,
            $provinsi,
            $kabupaten,
            $lokasi,
            $rumah_rusak,
            $meninggal,
            $anteseden_efektif,
            $hujan_harian,
            $link_dokumentasi,
            $foto
        );

        try {
            $stmt_insert->execute();
            $total_insert++;
        } catch (Exception $e) {
            $total_gagal++;
        }
    }

    fclose($handle);

    tampil_hasil(
        "Hasil Import Data Banjir",
        $total_baris,
        $total_insert,
        $total_duplikat,
        $total_gagal
    );

    exit;
}

?>