<?php

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

require_once 'koneksi.php';

$namaTabel = 'data_hujan';

$kolom = [
    'id' => 'id',
    'tanggal' => 'tanggal',
    'provinsi' => 'provinsi',
    'kode' => 'kode',
    'lokasi' => 'lokasi',
    'koordinat' => 'koordinat',
    'durasi_anteseden' => 'durasi_anteseden',
    'hujan_anteseden' => 'hujan_anteseden',
    'intensitas_anteseden' => 'intensitas_anteseden',
    'durasi_kritis' => 'durasi_kritis',
    'intensitas_kritis' => 'intensitas_kritis',
    'kumulatif_3_hari' => 'kumulatif_3_hari',
    'kumulatif_5_hari' => 'kumulatif_5_hari',
    'kumulatif_10_hari' => 'kumulatif_10_hari',
    'kumulatif_15_hari' => 'kumulatif_15_hari',
    'region' => 'Region'
];

function jsonKeluar($data, int $status = 200): void
{
    http_response_code($status);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_UNESCAPED_SLASHES |
        JSON_PRESERVE_ZERO_FRACTION
    );

    exit;
}

function nilaiFloatNullable($value): ?float
{
    if ($value === null || trim((string) $value) === '') {
        return null;
    }

    $text = str_replace(',', '.', trim((string) $value));

    return is_numeric($text) ? (float) $text : null;
}

function ambilTahun($tanggal): ?string
{
    if ($tanggal === null || trim((string) $tanggal) === '') {
        return null;
    }

    $teks = trim((string) $tanggal);

    if (preg_match('/(19|20)\d{2}/', $teks, $match)) {
        return $match[0];
    }

    $timestamp = strtotime($teks);

    return $timestamp !== false
        ? date('Y', $timestamp)
        : null;
}

/**
 * Format koordinat database: W,S,E,N.
 * Fungsi mengembalikan titik tengah [latitude, longitude].
 */
function titikTengahKoordinat($koordinat): array
{
    if ($koordinat === null || trim((string) $koordinat) === '') {
        return [null, null];
    }

    $teks = trim((string) $koordinat, " \t\n\r\0\x0B\"");
    $bagian = preg_split('/\s*,\s*/', $teks);

    if (!is_array($bagian) || count($bagian) !== 4) {
        return [null, null];
    }

    $nilai = [];

    foreach ($bagian as $item) {
        $normal = preg_replace('/-\s+/', '-', trim((string) $item));
        $normal = str_replace(',', '.', (string) $normal);

        if (!is_numeric($normal)) {
            return [null, null];
        }

        $nilai[] = (float) $normal;
    }

    [$west, $south, $east, $north] = $nilai;

    $longitude = ($west + $east) / 2;
    $latitude = ($south + $north) / 2;

    if (
        $latitude < -90 ||
        $latitude > 90 ||
        $longitude < -180 ||
        $longitude > 180
    ) {
        return [null, null];
    }

    return [$latitude, $longitude];
}

if (!isset($conn) || !($conn instanceof mysqli)) {
    jsonKeluar(
        ['error' => 'Objek koneksi mysqli tidak tersedia dari koneksi.php.'],
        500
    );
}

if ($conn->connect_error) {
    error_log('Koneksi database gagal: ' . $conn->connect_error);

    jsonKeluar(
        ['error' => 'Koneksi ke database gagal.'],
        500
    );
}

$conn->set_charset('utf8mb4');

$select = [];

foreach ($kolom as $alias => $namaKolom) {
    $select[] = sprintf('`%s` AS `%s`', $namaKolom, $alias);
}

$sql = sprintf(
    'SELECT %s FROM `%s` ORDER BY `id` ASC',
    implode(', ', $select),
    $namaTabel
);

$result = $conn->query($sql);

if (!$result) {
    error_log('Query get_data.php gagal: ' . $conn->error);

    jsonKeluar(
        ['error' => 'Gagal mengambil data hujan dari database.'],
        500
    );
}

$output = [];

while ($row = $result->fetch_assoc()) {
    [$latitude, $longitude] = titikTengahKoordinat($row['koordinat']);

    $region = strtoupper(trim((string) ($row['region'] ?? '')));

    if (!in_array($region, ['A', 'B', 'C'], true)) {
        $region = null;
    }

    $output[] = [
        'id' => isset($row['id']) ? (int) $row['id'] : null,
        'tanggal' => $row['tanggal'] ?? null,
        'tahun' => ambilTahun($row['tanggal'] ?? null),
        'provinsi' => $row['provinsi'] ?? null,
        'kode' => $row['kode'] ?? null,
        'nama_stasiun' => $row['lokasi'] ?? null,
        'lokasi' => $row['lokasi'] ?? null,
        'koordinat' => $row['koordinat'] ?? null,
        'latitude' => $latitude,
        'longitude' => $longitude,
        'durasi_anteseden' => nilaiFloatNullable($row['durasi_anteseden'] ?? null),
        'hujan_anteseden' => nilaiFloatNullable($row['hujan_anteseden'] ?? null),
        'intensitas_anteseden' => nilaiFloatNullable($row['intensitas_anteseden'] ?? null),
        'durasi_kritis' => nilaiFloatNullable($row['durasi_kritis'] ?? null),
        'intensitas_kritis' => nilaiFloatNullable($row['intensitas_kritis'] ?? null),
        'kumulatif_3_hari' => nilaiFloatNullable($row['kumulatif_3_hari'] ?? null),
        'kumulatif_5_hari' => nilaiFloatNullable($row['kumulatif_5_hari'] ?? null),
        'kumulatif_10_hari' => nilaiFloatNullable($row['kumulatif_10_hari'] ?? null),
        'kumulatif_15_hari' => nilaiFloatNullable($row['kumulatif_15_hari'] ?? null),
        'region' => $region
    ];
}

$result->free();
$conn->close();

jsonKeluar($output);
