<?php
header('Content-Type: application/json');

include "koneksi.php";

$nama_tabel = "data_banjir"; 
$kolom_string_koordinat = "koordinat"; 
$kolom_nama_lokasi = "lokasi"; 
$kolom_tanggal = "tanggal";
$kolom_provinsi = "provinsi";
$kolom_kode = "kode";
$kolom_rumah_rusak = "rumah_rusak";
$kolom_meninggal = "meninggal";
$kolom_anteseden_efektif = "anteseden_efektif";
$kolom_hujan_harian = "hujan_harian";
$kolom_foto = "foto"; // Kolom untuk memanggil gambar

$output_lokasi = array(); 

function ambilTahun($tanggal) {
    if ($tanggal === null || trim((string)$tanggal) === '') return null;
    $teks = trim((string)$tanggal);
    if (preg_match('/(19|20)\d{2}/', $teks, $match)) return $match[0];
    $timestamp = strtotime($teks);
    if ($timestamp !== false) return date('Y', $timestamp);
    return null;
}

if (!isset($conn) || $conn->connect_error) {
    echo json_encode(['error' => 'Koneksi ke database gagal.']);
    exit; 
}

$sql = "SELECT 
            `$kolom_tanggal`,
            `$kolom_provinsi`,
            `$kolom_kode`,
            `$kolom_nama_lokasi`,
            `$kolom_string_koordinat`,
            `$kolom_anteseden_efektif`,
            `$kolom_hujan_harian`,
            `$kolom_rumah_rusak`,
            `$kolom_meninggal`,
            `$kolom_foto`
        FROM `$nama_tabel`
        WHERE `$kolom_string_koordinat` IS NOT NULL AND `$kolom_string_koordinat` != ''";

$result = $conn->query($sql);

if ($result) {
    if ($result->num_rows > 0) {
        while ($row = $result->fetch_assoc()) {
            $string_koordinat_dari_db = $row[$kolom_string_koordinat];
            $nama_lokasi_dari_db = $row[$kolom_nama_lokasi]; 

            $bagian_koordinat = explode(',', $string_koordinat_dari_db);

           if (count($bagian_koordinat) == 4) {
                $lon1 = floatval(trim($bagian_koordinat[0])); 
                $lat1 = floatval(trim($bagian_koordinat[1])); 
                $lon2 = floatval(trim($bagian_koordinat[2])); 
                $lat2 = floatval(trim($bagian_koordinat[3])); 

                $center_lon = ($lon1 + $lon2) / 2; 
                $center_lat = ($lat1 + $lat2) / 2;
                $lokasi_data = [
                    'tanggal' => isset($row[$kolom_tanggal]) ? $row[$kolom_tanggal] : null,
                    'tahun' => isset($row[$kolom_tanggal]) ? ambilTahun($row[$kolom_tanggal]) : null,
                    'provinsi' => isset($row[$kolom_provinsi]) ? $row[$kolom_provinsi] : null,
                    'kode' => isset($row[$kolom_kode]) ? $row[$kolom_kode] : null,
                    'nama_stasiun' => $nama_lokasi_dari_db, 
                    'latitude' => $center_lat,
                    'longitude' => $center_lon,
                    'anteseden_efektif' => isset($row[$kolom_anteseden_efektif]) ? floatval($row[$kolom_anteseden_efektif]) : null,
                    'hujan_harian' => isset($row[$kolom_hujan_harian]) ? floatval($row[$kolom_hujan_harian]) : null,
                    'rumah_rusak' => isset($row[$kolom_rumah_rusak]) ? intval($row[$kolom_rumah_rusak]) : null,
                    'meninggal' => isset($row[$kolom_meninggal]) ? intval($row[$kolom_meninggal]) : null,
                    'foto' => isset($row[$kolom_foto]) ? $row[$kolom_foto] : null,
                ];
                $output_lokasi[] = $lokasi_data;
            }
        }
        $result->free();
    }
} else {
    $output_lokasi = ['error' => 'Terjadi kesalahan pada server.'];
}

$conn->close();
echo json_encode($output_lokasi);
?>