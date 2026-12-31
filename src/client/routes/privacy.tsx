import { createFileRoute } from "@tanstack/react-router";
import {
  LegalList,
  LegalPage,
  LegalSection,
  Operator,
} from "../components/legal-page.tsx";

export const Route = createFileRoute("/privacy")({ component: Privacy });

// Keep this true to what the app does, and to docs/datenschutz.md.
function Privacy() {
  return (
    <LegalPage title="Gizlilik politikası" updated="31 Aralık 2026">
      <p>
        Imtihan Manager, okulların sözlü sınav hazırlayıp yapmasını sağlayan bir
        uygulamadır. Bu sayfa hangi verilerin neden işlendiğini anlatır.
      </p>
      <LegalSection title="Sorumlular">
        <p>
          Öğrenci ve sınav verilerinden, uygulamayı kullanan okul sorumludur.
          İşletmeci bu verileri okul adına işler.
        </p>
        <Operator />
      </LegalSection>
      <LegalSection title="İşlenen veriler">
        <LegalList>
          <li>
            Kullanıcılar: ad, e-posta adresi, rol, yapılan sınavlar, parolanın
            yalnızca şifrelenmiş özeti, oturumun IP adresi ve tarayıcı bilgisi.
          </li>
          <li>
            Öğrenciler: ad, soyad, öğrenci numarası, sınıf, sınavlar, sorulan
            sorular, puanlar ve notlar. Öğrencilerin hesabı yoktur.
          </li>
        </LegalList>
        <p>
          Veriler yalnızca giriş yapmak, sınavları yürütmek, sonuçları göstermek
          ve uygulamayı güvenli tutmak için kullanılır. Satılmaz, reklam ya da
          izleme için kullanılmaz.
        </p>
      </LegalSection>
      <LegalSection title="Google ile giriş">
        <p>
          Google ile girişi seçerseniz uygulama Google’dan adınızı, e-posta
          adresinizi, profil resminizin adresini ve Google hesap kimliğinizi
          alır. Profil resmi ve Google erişim anahtarları saklanmaz. Diğer
          bilgiler yalnızca hesabınızı oluşturmak ve sizi tanımak için
          kullanılır. Uygulama Gmail, Drive ya da takvim gibi başka Google
          verilerinize erişmez.
        </p>
        <p>
          Google, uygulamaya ne zaman giriş yaptığınızı öğrenir. Öğrenci
          verileri Google’a gönderilmez. Uygulamanın bağlantısını Google
          hesabınızın ayarlarından kaldırabilirsiniz.
        </p>
      </LegalSection>
      <LegalSection title="Verileri kimler görür">
        <LegalList>
          <li>
            Kurumun yöneticileri kurumun bütün verilerini, sınav görevlileri
            yalnızca kendi yaptıkları sınavları görür. Kurumlar birbirinin
            verilerini göremez.
          </li>
          <li>
            Sunucu ve yedekleme hizmeti sağlayıcıları verileri işletmeci adına
            barındırır.
          </li>
        </LegalList>
      </LegalSection>
      <LegalSection title="Çerezler">
        <p>
          Uygulama yalnızca giriş için gerekli çerezleri kullanır. Seçtiğiniz
          tema tarayıcınızda saklanır. İzleme çerezi yoktur.
        </p>
      </LegalSection>
      <LegalSection title="Saklama ve silme">
        <p>
          Sınav verilerinin ne kadar saklanacağına okul karar verir. Yöneticiler
          sonuçları ya da bir öğrenciyi bütün sonuçlarıyla silebilir.
          Hesabınızın silinmesini kurum yöneticinizden ya da işletmeciden isteyebilirsiniz. Silinen
          veriler, süresi dolana kadar yedeklerde kalabilir.
        </p>
      </LegalSection>
      <LegalSection title="Haklarınız">
        <p>
          Verilerinize erişmeyi, düzeltilmesini, silinmesini ya da işlenmesinin
          sınırlandırılmasını isteyebilir, işlenmesine itiraz edebilirsiniz.
          Bunun için önce okulunuza başvurun. Yetkili veri koruma kurumuna
          şikâyette de bulunabilirsiniz.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
