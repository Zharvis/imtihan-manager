# Oral exams

The language of a school's oral exams: how questions are organized, and how an exam is put together from them.

## Question bank

**Question**:
Something a student is asked aloud, optionally with a model answer and **Criteria**. It has no points of its own. In the bank it stands alone with at most one **Place**, or belongs to one **Question Set**. A simple one can be written in an **Exam** instead, in a **Number Slot**.

**Field** (_Alan_):
A broad area of knowledge, such as mathematics or physics.
_Avoid_: Category, subject

**Course** (_Ders_):
A branch taught within one **Field**, such as calculus. Not a group of students, which is a **Class**.
_Avoid_: Category, lesson

**Topic** (_Konu_):
A specific matter within one **Course**, such as the Pythagorean theorem.
_Avoid_: Category, tag

**Place**:
Any one **Field**, **Course** or **Topic**, as the spot where a **Question** or **Question Set** sits. Each course belongs to one field, and each topic to one course.
_Avoid_: Category, folder, level

**Uncategorized** (_Kategorisiz_):
Said of a **Question** or **Question Set** without a **Place**. One that sits directly in a **Field** or **Course** is not uncategorized.

**Question Type** (_Soru türü_):
What determines how a **Question** behaves in an exam. Every question has exactly one: **Basic Question** or **Number Question**.
_Avoid_: Kind, category

**Basic Question** (_Temel soru_):
The **Question Type** that is asked aloud and scored by its **Criteria**, or directly by the examiner when it has none.

**Number Question** (_Sayı sorusu_):
The **Question Type** whose text contains a random whole number from the question's own range, such as the page a student has to read aloud. It is scored like a **Basic Question**.
_Avoid_: Number picker

**Question Set** (_Soru seti_):
An ordered list of connected **Questions**, optionally titled, that are always asked together and in that order. Its questions belong to it alone, are never asked outside it, and share its one **Place**, if it has one.
_Avoid_: Group, chain, linked questions

**Withdraw**:
To take a **Question** or **Question Set** out of use, by archiving it, or by deleting it if no created **Exam** uses it.

**Criterion** (_Ölçüt_):
One thing an answer is judged on. Its weight sets its share of whatever points the **Slot** gives the **Question**.

## Exams

**Exam** (_Sınav_):
An ordered set of **Sections** given to one or more **Classes**.
_Avoid_: Quiz, test

**Section** (_Bölüm_):
A titled, ordered group of **Slots** within an **Exam**.

**Slot**:
A place in a **Section** where each student gets one **Question**, drawn from the questions picked for it, unless it is a **Fixed Slot** or a **Number Slot**. It sets the most points that question can earn, and the fewest, which is 0 unless the exam uses minimums. Those are set for each slot, or for all as one percentage of their most points.
_Avoid_: Question category

**Fixed Slot** (_Sabit soru_):
A **Slot** that asks every student the same heading, written in the **Exam** itself instead of drawn from the question bank. It belongs to the question or **Question Set** before it in its **Section**, and stands alone when it comes first.
_Avoid_: Simple question, heading question

**Number Slot** (_Sayı sorusu_):
A **Slot** with a **Number Question** written in the **Exam** itself, with its range, instead of drawn from the question bank. It has no model answer or **Criteria**. It shares its Turkish name with the question type, because to teachers it is the same thing.

**Linked Slots**:
Consecutive **Slots** in one **Section** that are filled together by one **Question Set**, drawn from the sets picked for them. Only sets with exactly as many questions as there are slots can be picked, and each slot still sets its own points.
_Avoid_: Slot group, block

**Class** (_Sınıf_):
A group of students. Not a **Course**.
