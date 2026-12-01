import Image from "next/image";
import { TombolPasangPublik } from "@/components/tata-letak/pasang-aplikasi";

export default function LayoutPublik({ children }: LayoutProps<"/">) {
  return (
    <main className="safe-publik flex min-h-dvh items-center justify-center">
      <div className="grid w-full max-w-4xl items-center gap-8 md:grid-cols-[1fr_minmax(0,26rem)] md:gap-12">
        <section className="flex flex-col items-center text-center md:items-start md:text-left">
          <Image
            src="/lambang-kalsel.png"
            alt="Lambang Provinsi Kalimantan Selatan"
            width={120}
            height={168}
            priority
            className="h-28 w-auto drop-shadow-md md:h-40"
          />
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-judul md:text-5xl">SIPETI</h1>
          <p className="mt-1.5 text-base font-semibold text-judul/90 md:text-lg">
            Sistem Informasi Pengajuan Cuti Pegawai
          </p>
          <p className="mt-2 max-w-sm text-sm text-slate-700 md:text-base">
            Dinas Energi dan Sumber Daya Mineral Provinsi Kalimantan Selatan.
          </p>
        </section>
        <div className="grid gap-3">
          <section className="kaca rounded-2xl p-5 sm:p-7">{children}</section>
          <TombolPasangPublik />
        </div>
      </div>
    </main>
  );
}
