import type { ErrorCode } from "../../shared/errors.ts";

export const API_ERRORS: Record<ErrorCode, string> = {
  not_found: "Kayıt bulunamadı.",
  admin_only: "Bu işlem yalnızca yöneticilere açık.",
  in_use: "Bu kayıt kullanıldığı için silinemez.",
  invalid_reference: "Seçilen kayıtlardan biri artık yok. Sayfayı yenileyin.",
  exam_locked: "Sınav oluşturulduğu için artık düzenlenemez.",
  exam_not_ready: "Sınavda giderilmesi gereken eksikler var.",
  exam_not_available: "Bu sınav henüz kullanıma açılmadı.",
  exam_cannot_fill:
    "Sınavın bazı sıralarına yetecek etkin soru ya da soru seti kalmamış. Önce arşivlenenleri geri alın.",
  question_needed:
    "Bu soru olmadan oluşturulmuş bir sınavın soruları yetmiyor. Önce o sınavı arşivleyin.",
  set_needed:
    "Bu set olmadan oluşturulmuş bir sınavın soru setleri yetmiyor. Önce o sınavı arşivleyin.",
  set_in_exam:
    "Bu set oluşturulmuş bir sınavda kullanılıyor. Soru eklenemez, çıkarılamaz ve sırası değiştirilemez.",
  question_type_locked: "Kaydedilmiş bir sorunun türü değiştirilemez.",
  place_name_taken: "Aynı yerde bu adda bir kayıt zaten var.",
  student_not_in_exam: "Öğrencinin sınıfı bu sınava atanmamış.",
  student_archived: "Öğrenci arşivlenmiş. Önce arşivden çıkarın.",
  not_your_attempt: "Bu sınavı yalnızca başlatan görevli sürdürebilir.",
  attempt_closed: "Bu sınav bitirilmiş ya da iptal edilmiş.",
  attempt_in_progress:
    "Devam eden bir sınav silinemez. Önce bitirilmeli ya da iptal edilmeli.",
  attempt_not_finished: "Yalnızca bitirilmiş bir sınav yeniden açılabilir.",
  attempt_incomplete: "Bitirmek için her soruya puan verin.",
  already_drawn: "Bu sıra için zaten bir soru çekildi.",
  draw_closed: "Bu soru değiştirilmiş. Sayfayı yenileyin.",
  draw_changed:
    "Bir soru bu arada değiştirilmiş. Eski soruya verdiğiniz puan veya not kaydedilmedi.",
  no_questions_left: "Bu sıra için çekilecek başka soru kalmadı.",
  no_sets_left: "Bu sıralar için çekilecek başka soru seti kalmadı.",
  no_numbers_left: "Bu soru için çekilecek başka sayı kalmadı.",
  fixed_slot: "Sabit soru değiştirilemez.",
  number_slot: "Bu sorunun yalnızca sayısı değiştirilebilir.",
  invalid_score: "Puan geçersiz.",
  reset_not_allowed: "Bu hesabın parolası buradan sıfırlanamaz.",
  member_elsewhere:
    "Bu kişi başka bir kurumun da üyesi. Parolasını yalnızca sistem yöneticisi sıfırlayabilir.",
  internal: "Bir şeyler ters gitti. Tekrar deneyin.",
};

const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-posta ya da parola hatalı.",
  INVITATION_REQUIRED: "Bu e-posta adresi için geçerli bir davet gerekiyor.",
  INVITATION_NOT_FOUND: "Davet bulunamadı ya da süresi doldu.",
  INVITATION_LIMIT_REACHED: "Bekleyen davet sayısı sınıra ulaştı.",
  YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION:
    "Bu davet başka bir e-posta adresi için.",
  USER_ALREADY_EXISTS: "Bu e-posta adresiyle bir hesap zaten var.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "Bu e-posta adresiyle bir hesap zaten var.",
  USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION: "Bu kişi zaten üye.",
  USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION: "Bu kişi zaten davet edildi.",
  MEMBER_NOT_FOUND: "Bu kişi artık üye değil. Sayfayı yenileyin.",
  YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER:
    "Bu üyenin rolünü değiştirme yetkiniz yok.",
  YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER:
    "Bu üyeyi çıkarma yetkiniz yok.",
  INVALID_TOKEN:
    "Bağlantı geçersiz ya da süresi dolmuş. Yöneticinizden yeni bir bağlantı isteyin.",
  // Google sends people back to the page with one of these in the URL.
  account_not_linked:
    "Bu e-posta adresiyle bir hesap zaten var. Parolanızla giriş yapın, sonra Ayarlar sayfasından Google hesabınızı bağlayın.",
  access_denied: "Google ile giriş iptal edildi.",
  state_mismatch: "Google ile giriş yarım kaldı. Tekrar deneyin.",
  email_does_not_match:
    "Google hesabınızın e-posta adresi buradaki adresinizle aynı olmalı.",
  account_already_linked_to_different_user:
    "Bu Google hesabı başka bir kullanıcıya bağlı.",
  PASSWORD_TOO_SHORT: "Parola çok kısa.",
  PASSWORD_TOO_LONG: "Parola çok uzun.",
};

/** `detail` is a name the server adds for some codes. */
export function apiErrorMessage(
  status: number,
  code: unknown,
  detail?: unknown,
) {
  if (code === "question_needed" && typeof detail === "string") {
    return `Bu soru olmadan “${detail}” sınavının soruları yetmiyor. Önce sınavı arşivleyin.`;
  }
  if (code === "set_needed" && typeof detail === "string") {
    return `Bu set olmadan “${detail}” sınavının soru setleri yetmiyor. Önce sınavı arşivleyin.`;
  }
  if (code === "set_in_exam" && typeof detail === "string") {
    return `Bu set “${detail}” sınavında kullanılıyor. Soru eklenemez, çıkarılamaz ve sırası değiştirilemez. Farklı sorular için yeni bir set oluşturun.`;
  }
  if (typeof code === "string" && code in API_ERRORS) {
    return API_ERRORS[code as ErrorCode];
  }
  if (status === 400) return "Girilen bilgiler geçersiz.";
  if (status === 401) return "Oturumunuz sona erdi. Yeniden giriş yapın.";
  if (status === 403) return "Bu kuruma erişiminiz yok.";
  return API_ERRORS.internal;
}

export function authErrorMessage(code?: string, status?: number) {
  if (status === 429) return "Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.";
  // The code can come from the URL, so it may be anything.
  return code && Object.hasOwn(AUTH_ERRORS, code)
    ? AUTH_ERRORS[code]
    : API_ERRORS.internal;
}
