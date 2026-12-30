import { createFileRoute } from "@tanstack/react-router";
import {
  LegalList,
  LegalPage,
  LegalSection,
  Operator,
} from "../components/legal-page.tsx";

export const Route = createFileRoute("/terms")({ component: Terms });

function Terms() {
  return (
    <LegalPage title="Kullanım koşulları" updated="30 Aralık 2026">
      <p>
        Imtihan Manager uygulamasını kullanarak bu koşulları kabul edersiniz.
        Okulunuzla işletmeci arasında ayrı bir sözleşme varsa önce o geçerlidir.
      </p>
      <LegalSection title="Hizmet">
        <p>
          Uygulama, okulların soru bankası oluşturmasını, sözlü sınav yapmasını
          ve sonuçları görmesini sağlar. Puanların değerlendirilmesinden ve
          verilen notlardan okul sorumludur.
        </p>
        <Operator />
      </LegalSection>
      <LegalSection title="Hesabınız">
        <LegalList>
          <li>Hesap yalnızca bir kurumun davetiyle açılır.</li>
          <li>
            Hesabınızı başkasına kullandırmayın. Parolanızı, davet ve parola
            sıfırlama bağlantılarınızı gizli tutun.
          </li>
          <li>
            Hesabınıza başkasının girdiğini düşünüyorsanız kurum yöneticinize
            hemen haber verin.
          </li>
          <li>Kurum yöneticiniz erişiminizi sonlandırabilir.</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="Doğru kullanım">
        <LegalList>
          <li>Uygulamayı yalnızca okulunuzun verdiği görev için kullanın.</li>
          <li>
            Öğrenci verilerini yetkisiz kişilerle paylaşmayın ve notlara sınavla
            ilgisi olmayan kişisel bilgiler yazmayın.
          </li>
          <li>
            Yetkiniz olmayan verilere erişmeye ya da hizmeti aksatmaya
            çalışmayın.
          </li>
          <li>Yalnızca kullanma hakkınız olan içerikleri ekleyin.</li>
        </LegalList>
      </LegalSection>
      <LegalSection title="İçerik">
        <p>
          Eklenen sorular ve sınav verileri okulda ya da asıl hak sahibinde
          kalır. İşletmeci bunları yalnızca hizmeti sunmak için kullanır.
        </p>
      </LegalSection>
      <LegalSection title="Kesintiler ve sorumluluk">
        <p>
          Hizmetin kesintisiz ya da hatasız olacağı garanti edilmez. Önemli
          sonuçların bir kopyasını saklayın. Yasaların sınırlanmasına izin
          vermediği sorumluluklar ve haklar saklıdır.
        </p>
      </LegalSection>
      <LegalSection title="Değişiklikler">
        <p>
          Bu koşullar değişebilir. Güncel hâli ve tarihi her zaman bu
          sayfadadır.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
