import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  catatAudit: vi.fn(),
  wajibLogin: vi.fn(),
  punyaHakAkses: vi.fn(),
  bolehDokumenPribadi: vi.fn(),
  bolehKelolaDokumen: vi.fn(),
  hakFolder: vi.fn(),
  maksUkuranDokumenMb: vi.fn(),
  dokumenCreate: vi.fn(),
  dokumenBerkasCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/server/audit", () => ({ catatAudit: mocks.catatAudit }));
vi.mock("@/server/auth/pengguna", () => ({
  wajibLogin: mocks.wajibLogin,
  punyaHakAkses: mocks.punyaHakAkses,
}));
vi.mock("@/server/layanan/akses-dokumen", () => ({
  bolehDokumenPribadi: mocks.bolehDokumenPribadi,
  bolehKelolaDokumen: mocks.bolehKelolaDokumen,
  hakFolder: mocks.hakFolder,
}));
vi.mock("@/server/pengaturan", () => ({ maksUkuranDokumenMb: mocks.maksUkuranDokumenMb }));
vi.mock("@/server/db", () => ({
  db: {
    $transaction: mocks.transaction,
    dokumen: { create: mocks.dokumenCreate },
    dokumenBerkas: { create: mocks.dokumenBerkasCreate },
  },
}));

import { unggahDokumenOrganisasi, unggahDokumenPribadi } from "@/server/aksi/dokumen";
import { GalatKonfigurasiBerkas, pesanGalatPenyimpanan } from "@/server/dokumen/penyimpanan";

const KUNCI_UJI = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const PEGAWAI_ID = "11111111-1111-4111-8111-111111111111";
const FOLDER_ID = "22222222-2222-4222-8222-222222222222";
const DOK_ID = "33333333-3333-4333-8333-333333333333";
const PDF_CONTOH = new Uint8Array(Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"));

function buatFormDokumen(denganKategori: boolean) {
  const fd = new FormData();
  fd.set("berkas", new File([PDF_CONTOH], "sk-pangkat.pdf", { type: "application/pdf" }));
  fd.set("nama", "SK Pangkat Uji");
  if (denganKategori) fd.set("kategori", "SK_PANGKAT");
  return fd;
}

describe("penanganan galat unggah dokumen (anti layar server error)", () => {
  const envAsli = { ...process.env };
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env.PENYIMPANAN_DOKUMEN = "db";
    process.env.BERKAS_KUNCI = KUNCI_UJI;
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mocks.wajibLogin.mockResolvedValue({
      userId: "u-1",
      pegawai: { id: PEGAWAI_ID },
    });
    mocks.bolehDokumenPribadi.mockReturnValue(true);
    mocks.hakFolder.mockResolvedValue({ lihat: true, kelola: true });
    mocks.maksUkuranDokumenMb.mockResolvedValue(4);
    mocks.dokumenCreate.mockImplementation(async ({ data }: { data: { namaTampilan: string; ruang: string; kategoriPribadi?: string; ukuran: number } }) => ({
      id: DOK_ID,
      ...data,
    }));
    mocks.dokumenBerkasCreate.mockResolvedValue({ dokumenId: DOK_ID });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        dokumen: { create: mocks.dokumenCreate },
        dokumenBerkas: { create: mocks.dokumenBerkasCreate },
      }),
    );
  });

  afterEach(() => {
    errorSpy.mockRestore();
    process.env = { ...envAsli };
  });

  it("memetakan galat konfigurasi, tabel dokumen_berkas hilang, disk terkunci, dan koneksi DB ke pesan Bahasa Indonesia yang ramah", () => {
    expect(pesanGalatPenyimpanan(new GalatKonfigurasiBerkas())).toContain("Kunci enkripsi");

    const errP2021 = Object.assign(new Error("The table `public.dokumen_berkas` does not exist"), { code: "P2021" });
    expect(pesanGalatPenyimpanan(errP2021)).toContain("dokumen_berkas");

    const errPg42P01 = Object.assign(new Error('relation "dokumen_berkas" does not exist'), {
      meta: { driverAdapterError: { cause: { code: "42P01" } } },
    });
    expect(pesanGalatPenyimpanan(errPg42P01)).toContain("dokumen_berkas");

    const errDisk = Object.assign(new Error("EROFS: read-only file system"), { code: "EROFS" });
    expect(pesanGalatPenyimpanan(errDisk)).toContain("PENYIMPANAN_DOKUMEN");

    const errKoneksi = Object.assign(new Error("Can't reach database server"), { code: "P1001" });
    expect(pesanGalatPenyimpanan(errKoneksi)).toContain("Koneksi ke database");

    const errLain = new Error("SELECT secret_internal_sql_error");
    const pesanLain = pesanGalatPenyimpanan(errLain);
    expect(pesanLain).toContain("Gagal menyimpan dokumen");
    expect(pesanLain).not.toContain("secret_internal_sql_error");
  });

  it("unggahDokumenPribadi berhasil normal saat konfigurasi & tabel dokumen_berkas siap", async () => {
    const res = await unggahDokumenPribadi(null, {}, buatFormDokumen(true));
    expect(res.galat).toBeUndefined();
    expect(res.sukses).toContain("SK Pangkat Uji");
    expect(typeof res.stempel).toBe("number");
    expect(mocks.dokumenBerkasCreate).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dokumen");
  });

  it("unggahDokumenPribadi menangkap tabel dokumen_berkas belum ada (P2021) tanpa melempar error fatal", async () => {
    mocks.dokumenBerkasCreate.mockRejectedValueOnce(
      Object.assign(new Error("The table `public.dokumen_berkas` does not exist in the current database."), {
        code: "P2021",
      }),
    );

    const res = await unggahDokumenPribadi(null, {}, buatFormDokumen(true));
    expect(res.sukses).toBeUndefined();
    expect(res.galat).toContain("dokumen_berkas");
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("unggahDokumenPribadi menangkap BERKAS_KUNCI kosong tanpa melempar error fatal", async () => {
    process.env.BERKAS_KUNCI = "";

    const res = await unggahDokumenPribadi(null, {}, buatFormDokumen(true));
    expect(res.sukses).toBeUndefined();
    expect(res.galat).toContain("Kunci enkripsi");
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("unggahDokumenOrganisasi menangkap galat disk terkunci (EROFS) dan galat tabel hilang (42P01) tanpa menjatuhkan halaman", async () => {
    mocks.dokumenBerkasCreate.mockRejectedValueOnce(
      Object.assign(new Error("EROFS: read-only file system, mkdir '/var/task/.data'"), { code: "EROFS" }),
    );
    const resDisk = await unggahDokumenOrganisasi(FOLDER_ID, {}, buatFormDokumen(false));
    expect(resDisk.sukses).toBeUndefined();
    expect(resDisk.galat).toContain("PENYIMPANAN_DOKUMEN");

    mocks.dokumenBerkasCreate.mockRejectedValueOnce(
      Object.assign(new Error('relation "dokumen_berkas" does not exist'), { code: "42P01" }),
    );
    const resTabel = await unggahDokumenOrganisasi(FOLDER_ID, {}, buatFormDokumen(false));
    expect(resTabel.sukses).toBeUndefined();
    expect(resTabel.galat).toContain("dokumen_berkas");
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
