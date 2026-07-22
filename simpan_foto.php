<?php
header('Content-Type: application/json');
include "koneksi.php";

if (isset($_POST['kode']) && isset($_POST['foto'])) {
    $kode = $conn->real_escape_string($_POST['kode']);
    $foto = $conn->real_escape_string($_POST['foto']);

    $sql = "UPDATE data_banjir SET foto = '$foto' WHERE kode = '$kode'";

    if ($conn->query($sql) === TRUE) {
        if ($conn->affected_rows > 0) {
            echo json_encode(['status' => 'success', 'message' => 'Foto berhasil diperbarui.']);
        } else {
            echo json_encode(['status' => 'error', 'message' => 'Kode tidak ditemukan.']);
        }
    } else {
        echo json_encode(['status' => 'error', 'message' => 'Error eksekusi database.']);
    }
} else {
    echo json_encode(['status' => 'error', 'message' => 'Data tidak lengkap.']);
}
$conn->close();
?>