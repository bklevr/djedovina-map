/* Language: English or Croatian. Loaded first. The app is written in English; in Croatian mode the text on
   screen is looked up here as it appears. Names, addresses and anything you typed are never changed,
   because only whole phrases in this list are replaced. "#" stands for a number. A line ending in ":" also
   matches when something follows it. */
let LANG = "en"; try { LANG = localStorage.getItem("dj-lang") === "hr" ? "hr" : "en"; } catch (e) {}
const HR_LINES = `
Private map. Log in with your approved email address.|Privatna karta. Prijavite se odobrenom adresom e-pošte.
Email|E-pošta
Password|Lozinka
Log in|Prijava
Create an account|Otvori račun
Forgot your password?|Zaboravili ste lozinku?
Email me a sign-in link instead|Radije mi pošaljite poveznicu za prijavu
Approved email address|Odobrena adresa e-pošte
Choose a password (# characters or more)|Odaberite lozinku (najmanje # znakova)
Type it again|Upišite još jednom
Create account|Otvori račun
I already have an account|Već imam račun
Email me a reset link|Pošaljite mi poveznicu za novu lozinku
Back to log in|Natrag na prijavu
New password (# characters or more)|Nova lozinka (najmanje # znakova)
Save password|Spremi lozinku
Not now, open the map|Ne sada, otvori kartu
Email me a sign-in link|Pošaljite mi poveznicu za prijavu
Use a password instead|Prijava lozinkom
Link sent to|Poveznica je poslana na
. Open the link on this device. If the email also shows a #-digit code, you can type it here instead:|. Otvorite poveznicu na ovom uređaju. Ako je u poruci i kod od # znamenki, možete ga upisati ovdje:
Sign in|Prijava
Use a different email|Druga adresa e-pošte
Team access key (being retired)|Zajednički pristupni ključ (ukida se)
Open the map|Otvori kartu
access key|pristupni ključ
Create your account. Only approved addresses can register.|Otvorite račun. Registrirati se mogu samo odobrene adrese.
We email you a link to choose a new password.|Šaljemo vam poveznicu za odabir nove lozinke.
We email you a link that signs you in.|Šaljemo vam poveznicu za prijavu.
Choose a new password.|Odaberite novu lozinku.
New accounts are switched off at the moment.|Otvaranje računa trenutačno je isključeno.
That email and password do not match. No account yet? Create one first, or reset your password.|E-pošta i lozinka se ne podudaraju. Nemate račun? Najprije ga otvorite ili zatražite novu lozinku.
Too many emails were asked for. Use the newest one, or try again in an hour.|Zatraženo je previše poruka. Upotrijebite najnoviju ili pokušajte ponovno za sat vremena.
That is your current password. Choose a different one.|To je vaša sadašnja lozinka. Odaberite drugu.
The sign-in library did not load. Reload the page.|Prijava se nije učitala. Osvježite stranicu.
One moment…|Trenutak…
The two passwords are not the same.|Lozinke nisu jednake.
Use # characters or more.|Upišite najmanje # znakova.
checking…|provjera…
The code is # digits.|Kod ima # znamenki.
Your sign-in has ended. Request a new link to carry on.|Prijava je istekla. Prijavite se ponovno.
That key is not right.|Ključ nije točan.
Could not reach the database:|Baza podataka nije dostupna:
Sign-in link did not work:|Poveznica za prijavu nije uspjela:
Ask|Pitaj
Today|Danas
Map|Karta
For sale & rent|Prodaja i najam
Sites|Lokacije
Research|Istraživanje
People|Osobe
Contacts|Kontakti
Activity|Promjene
Operations|Predmeti
Sales|Poslovi
More|Više
Menu|Izbornik
Main pages|Glavne stranice
Search|Traži
Search address, parcel or building|Traži adresu, česticu ili zgradu
Notifications|Obavijesti
Settings and team|Postavke i tim
Court notices|Sudske objave
Briefings|Pregledi
Features and tour|Mogućnosti i vodič
Refresh data|Osvježi podatke
Sign out|Odjava
Colours: Same as device|Boje: kao na uređaju
Colours: Light|Boje: svijetle
Colours: Dark|Boje: tamne
Close|Zatvori
How this page works|Kako radi ova stranica
Signed in as|Prijavljeni ste kao
Filters|Filtri
Buildable|Gradivo
For sale|Na prodaju
Join into a site|Spoji u lokaciju
Satellite|Satelit
Streets|Ulice
Parcel numbers|Brojevi čestica
Select an area|Odaberi područje
Map tools|Alati karte
where am I|gdje sam
Where am I|Gdje sam
Cadastral municipality|Katastarska općina
All|Sve
Status|Status
All parcels|Sve čestice
Not researched|Neistraženo
Tracked (any stage)|Praćeno (bilo koja faza)
Scouting #–#|Izviđanje #–#
Family research #|Istraživanje obitelji #
Contact #–#|Kontakt #–#
Title works #|Sređivanje vlasništva #
Deal #–#|Posao #–#
Close & exit #–#|Zaključenje i izlaz #–#
Close and exit #–#|Zaključenje i izlaz #–#
Scouting (#–#)|Izviđanje (#–#)
Family research (#)|Istraživanje obitelji (#)
Contact (#–#)|Kontakt (#–#)
Title works (#)|Sređivanje vlasništva (#)
Deal (#–#)|Posao (#–#)
Close & exit (#–#)|Zaključenje i izlaz (#–#)
Area m²|Površina m²
min|od
max|do
Zoning|Namjena
Any|Bilo koje
Not set yet|Nije upisano
Building (građevinsko)|Građevinsko
Agricultural (poljoprivredno)|Poljoprivredno
Forest (šuma)|Šuma
Mixed|Mješovito
building|građevinsko
agricultural|poljoprivredno
forest|šuma
mixed|mješovito
zoning…|namjena…
Buildable zone|Građevinsko područje
Fully inside|U cijelosti unutar
Fully or partly inside|U cijelosti ili djelomično
Outside|Izvan
Owners recorded|Upisani vlasnici
None yet|Još nijedan
# or more|# ili više
Score ≥|Ocjena ≥
Score|Ocjena
Split family|Usitnjena obitelj
#+ sibling parcels|#+ srodnih čestica
Clear|Očisti
Legend ▾|Legenda ▾
Legend ▸|Legenda ▸
Buildable zones (ISPU spatial plans — for orientation only)|Građevinska područja (prostorni planovi ISPU, samo za orijentaciju)
Inside a buildable zone|Unutar građevinskog područja
Partly inside|Djelomično unutar
partly buildable|djelomično gradivo
outside the buildable zone|izvan građevinskog područja
buildable|gradivo
Zone boundary|Granica područja
Saved pin (parcel not loaded yet)|Spremljena točka (čestica još nije učitana)
Court notice on this parcel|Sudska objava za ovu česticu
Zoomed out: one dot per parcel — zoom in for boundaries|Iz daljine: jedna točka po čestici. Približite za granice
Live court notices|Aktualne sudske objave
No live notices.|Nema aktualnih objava.
deadline passed|rok je prošao
# days left|još # dana
Settings|Postavke
Stored in the shared database — applies to the whole team.|Sprema se u zajedničku bazu i vrijedi za cijeli tim.
Google Maps API key|Google Maps ključ
(enables in-app Street View)|(uključuje Street View u aplikaciji)
Save settings|Spremi postavke
Your account|Vaš račun
Change password|Promijeni lozinku
Team|Tim
Only these addresses can register and log in.|Samo se ove adrese mogu registrirati i prijaviti.
Approve this address|Odobri ovu adresu
Email address|Adresa e-pošte
Name|Ime
Remove|Ukloni
Remove access?|Ukloniti pristup?
Owner, account ready, not used yet|Vlasnik, račun je spreman, još nije korišten
Member, account ready, not used yet|Član, račun je spreman, još nije korišten
Owner, not registered yet|Vlasnik, još nije registriran
Member, not registered yet|Član, još nije registriran
Language|Jezik
Notifications on|Obavijesti uključene
Include new court notices|Uključi nove sudske objave
Nothing new since you last looked.|Ništa novo od zadnjeg pregleda.
Notifications are switched off.|Obavijesti su isključene.
Next steps|Sljedeći koraci
Court deadlines|Sudski rokovi
Pipeline|Tijek predmeta
Data health|Stanje podataka
Best sheets to work on|Najbolji posjedovni listovi
Changed this week|Promjene ovaj tjedan
all good|sve u redu
Loading…|Učitavanje…
parcels on the map|čestica na karti
people in the registry|osoba u registru
prospects|predmeta
registry changes in # days|promjena u registrima u # dana
live court notices|aktualnih sudskih objava
no date|bez datuma
today|danas
tomorrow|sutra
in # days|za # dana
in # day|za # dan
# days late|kasni # dana
# open task|# otvoren zadatak
# open tasks|# otvorenih zadataka
Nothing is scheduled. Open a prospect to plan its next step.|Ništa nije zakazano. Otvorite predmet i odredite sljedeći korak.
No prospects yet. Add them from the map.|Još nema predmeta. Dodajte ih s karte.
No open deadlines.|Nema otvorenih rokova.
No changes in the last # days.|Nema promjena u zadnjih # dana.
Court notices did not load.|Sudske objave nisu se učitale.
Show|Prikaži
Review|Pregledaj
Open|Otvori
No prospects with no next step|Svi predmeti imaju sljedeći korak
No prospects with an overdue task|Nijedan predmet nema zakašnjeli zadatak
No prospects saved as a pin with no parcel linked|Svi predmeti povezani su s česticom
No prospects with no owner on file|Svi predmeti imaju upisanog vlasnika
No deals without a market rate or an offer|Svi poslovi imaju tržišnu cijenu i ponudu
# prospects with no next step|Predmeti bez sljedećeg koraka: #
# prospect with no next step|Predmeti bez sljedećeg koraka: #
# prospects with an overdue task|Predmeti sa zakašnjelim zadatkom: #
# prospect with an overdue task|Predmeti sa zakašnjelim zadatkom: #
# prospects saved as a pin with no parcel linked|Predmeti bez povezane čestice: #
# prospect saved as a pin with no parcel linked|Predmeti bez povezane čestice: #
# prospects with no owner on file|Predmeti bez upisanog vlasnika: #
# prospect with no owner on file|Predmeti bez upisanog vlasnika: #
# deals without a market rate or an offer|Poslovi bez tržišne cijene ili ponude: #
# deal without a market rate or an offer|Poslovi bez tržišne cijene ili ponude: #
Owner reading: # of # parcels (#%)|Čitanje vlasnika: # od # čestica (#%)
Map harvest: # of # tiles|Preuzimanje karte: # od # polja
Every owner line is matched to a person|Svaki upis vlasnika povezan je s osobom
# owner lines waiting to be matched to a person|Upisi vlasnika koji čekaju povezivanje s osobom: #
# or more owner lines waiting to be matched to a person|Upisi vlasnika koji čekaju povezivanje s osobom: # ili više
No cadastre and land registry disagreements|Katastar i zemljišna knjiga se slažu
# places where the cadastre and land registry disagree|Mjesta gdje se katastar i zemljišna knjiga ne slažu: #
# place where the cadastre and land registry disagree|Mjesta gdje se katastar i zemljišna knjiga ne slažu: #
Every court notice is on the map|Sve sudske objave su na karti
# court notices not matched to a parcel on the map|Sudske objave bez čestice na karti: #
# court notice not matched to a parcel on the map|Sudske objave bez čestice na karti: #
# court notices past the deadline still listed|Sudske objave s isteklim rokom: #
Contacts and Ask are running|Kontakti i Pitaj rade
Contacts service did not answer|Usluga kontakata ne odgovara
New site|Nova lokacija
Neighbouring parcels joined into one building plot. Drafts are shared with your team; add a site to Operations to work on it.|Susjedne čestice spojene u jednu građevnu česticu. Skice dijelite s timom; dodajte lokaciju u Predmete kad počnete raditi na njoj.
Neighbouring parcels joined into one building plot. Drafts stay on this device; add a site to Operations to share it.|Susjedne čestice spojene u jednu građevnu česticu. Skice ostaju na ovom uređaju; dodajte lokaciju u Predmete da je podijelite.
Tap parcels on the map to join them into one site. Tap again to take one out.|Dodirnite čestice na karti da ih spojite u lokaciju. Ponovnim dodirom česticu uklanjate.
Zoom in first|Najprije približite kartu
until you see parcel boundaries.|dok ne vidite granice čestica.
Next to it|Odmah do nje
The numbers|Izračun
Building|Gradnja
Plot the building may cover|Dopuštena izgrađenost čestice
Floors above ground|Nadzemne etaže
Stairs and shared areas|Stubište i zajednički dijelovi
Flats|Stanovi
Storey height|Visina etaže
Sales (tax included)|Prodaja (s porezom)
Flat price|Cijena stana
Garage spaces|Garažna mjesta
Garage space price|Cijena garažnog mjesta
Outside spaces|Vanjska parkirna mjesta
Outside space price|Cijena vanjskog mjesta
Costs (before tax)|Troškovi (bez poreza)
Build cost|Trošak gradnje
Garage floor per space|Površina garaže po mjestu
Garage build cost|Trošak gradnje garaže
Paper and permits|Papiri i dozvole
Design and supervision|Projekt i nadzor
Utility contribution|Komunalni doprinos
Contingency|Nepredviđeno
Marketing and financing|Marketing i financiranje
Tax and target|Porez i cilj
Value added tax|PDV
Tax on buying the land|Porez na promet nekretnina
Profit tax|Porez na dobit
Asking price for the land|Tražena cijena zemljišta
Profit you want, on cost|Željena dobit, na trošak
Enter the flat price and build cost to see profit and the most you can pay for the land.|Upišite cijenu stana i trošak gradnje da vidite dobit i najviše što možete platiti za zemljište.
Enter the flat price to see profit and the most you can pay for the land.|Upišite cijenu stana da vidite dobit i najviše što možete platiti za zemljište.
Enter the build cost to see profit and the most you can pay for the land.|Upišite trošak gradnje da vidite dobit i najviše što možete platiti za zemljište.
Most you can pay for the land|Najviše što možete platiti za zemljište
That is|To je
Net profit at the asking price|Neto dobit po traženoj cijeni
Flat price needed to break even|Cijena stana za pokriće troška
Sales, tax included|Prodaja, s porezom
Sales after tax|Prodaja bez poreza
Costs without land|Troškovi bez zemljišta
Footprint|Tlocrtna površina
Built above ground|Izgrađeno nadzemno
Floor area to sell|Površina za prodaju
Average flat|Prosječan stan
Even free land does not reach #% profit with these numbers.|S ovim brojkama ni besplatno zemljište ne donosi #% dobiti.
All parcels touch: one site|Sve se čestice dodiruju: jedna lokacija
One parcel|Jedna čestica
# separate groups: these parcels do not all touch|Odvojenih skupina: #. Ove se čestice ne dodiruju sve
Owners on file for every parcel|Za svaku česticu upisan je vlasnik
No owner on file for # of #|Bez upisanog vlasnika: # od #
Buildable status unknown for # of #|Nepoznato je li gradivo: # od #
#% of the area is fully buildable|#% površine je u cijelosti gradivo
A parcel has no area on record, so the total is too low|Jedna čestica nema upisanu površinu pa je zbroj premalen
Klis plan: buildings with # or more flats are allowed only in the zone Mezanovci. Confirm in writing|Plan Klisa: zgrade s # ili više stanova dopuštene su samo u zoni Mezanovci. Zatražite pisanu potvrdu
Starting values: Klis plan (#% cover, adopted # Sep #) and Croatian tax rates. Design, utility, contingency and garage figures are estimates: replace them with quotes. Not planning or tax advice.|Početne vrijednosti: plan Klisa (izgrađenost #%, donesen #. 9. #.) i hrvatske porezne stope. Projekt, komunalni doprinos, nepredviđeno i garaža su procjene: zamijenite ih ponudama. Ovo nije prostorni ni porezni savjet.
Name this site|Naziv lokacije
Save draft|Spremi skicu
Building stage|Faza zgrade
All buildings|Sve zgrade
Hide buildings|Sakrij zgrade
Not a building|Nije zgrada
Planned|Planirano
Permit applied for|Zatražena dozvola
Pre-sale open|Pretprodaja otvorena
Under construction|U gradnji
Finished|Završeno
Stage history|Povijest faza
No building at this stage yet|Još nema zgrade u ovoj fazi
No building has a stage yet. Set it under Sites.|Nijedna zgrada još nema fazu. Postavite je u Lokacijama.
Could not save the stage:|Faza nije spremljena:
The plots you picked are not saved. Start a new site without them?|Odabrane čestice nisu spremljene. Započeti novu lokaciju bez njih?
Add to Operations|Dodaj u Predmete
Take out|Ukloni
Add|Dodaj
Site|Lokacija
Area|Površina
Parcels|Čestice
Most to pay for land|Najviše za zemljište
Net profit at asking price|Neto dobit po traženoj cijeni
Saved|Spremljeno
Saved by|Spremio
Delete|Izbriši
No sites yet. Press|Još nema lokacija. Pritisnite
, then tap neighbouring parcels on the map.|pa dodirnite susjedne čestice na karti.
# parcel|# čestica
# parcels|# čestica
Use it|Upotrijebi
Reload queue|Osvježi red
Loading the queue…|Učitavanje reda…
Queue is empty for this selection — every loaded parcel here has been read.|Red je prazan za ovaj odabir: sve učitane čestice su pročitane.
Save extract|Spremi izvadak
Could not load the queue:|Red se nije učitao:
folio no. (zk. ul.)|br. zk. uloška
encumbrances (sheet C), one line|tereti (list C), jedan redak
owners, one per line: Name | share | flags (no-oib, deceased, abroad)|vlasnici, jedan po retku: ime | udio | oznake (no-oib, deceased, abroad)
Planning (ISPU)|Prostorni plan (ISPU)
plomba|plomba
Families|Obitelji
Best sheets|Najbolji listovi
Match review|Provjera osoba
All municipalities|Sve općine
Any status|Bilo koji status
unknown|nepoznato
tracing|traži se
located|pronađeno
contacted|kontaktirano
responded|odgovoreno
agreed|dogovoreno
declined|odbijeno
deceased|pokojni
families only (hide state, city, companies)|samo obitelji (bez države, grada i tvrtki)
Name, address, or parcel no. (e.g. #/#)…|Ime, adresa ili br. čestice (npr. #/#)…
No people match — the owner harvest is still running; try a wider search.|Nema rezultata. Vlasnici se još učitavaju; pokušajte šire.
Person|Osoba
Address (as registered)|Adresa (kako je upisana)
Where|Gdje
Family|Obitelj
Municipality|Općina
Sheets|Listovi
Sheet|List
Folio|Uložak
sheet|list
folio|uložak
Area held m²|Površina u posjedu m²
Holders|Posjednici
Signals|Znakovi
Known|Poznato
No families yet for this selection.|Još nema obitelji za ovaj odabir.
No folios with #+ holders yet for this selection.|Još nema uložaka s #+ posjednika za ovaj odabir.
+ new person|+ nova osoba
Nothing to review — every holder line is tied to a person. ✓|Nema ništa za provjeru: svaki je upis povezan s osobom. ✓
Could not load:|Nije se učitalo:
Loading holdings…|Učitavanje posjeda…
No holdings recorded.|Nema upisanog posjeda.
Could not load holdings:|Posjed se nije učitao:
Show on the map|Prikaži na karti
Open in the state registry|Otvori u državnom registru
Already a prospect|Već je predmet
⚑ flag|⚑ označi
⚑ Flag|⚑ Označi
Watching|Praćeno
Stop watching|Prestani pratiti
👁 stop|👁 prestani
Kind|Vrsta
Last change|Zadnja promjena
Timeline|Vremenska crta
Look up a sheet or folio|Potraži list ili uložak
Watchlist|Praćenja
Cadastre vs. land registry|Katastar i zemljišna knjiga
last # days|zadnjih # dana
Last # days|Zadnjih # dana
all time|cijelo vrijeme
All time|Cijelo vrijeme
Last year|Zadnja godina
watched only|samo praćeno
Sheet, folio or parcel no. (e.g. #)…|Br. lista, uloška ili čestice (npr. #)…
No changes recorded yet in this period.|U ovom razdoblju još nema promjena.
No changes recorded yet on watched items in this period.|U ovom razdoblju nema promjena na praćenim stavkama.
No disagreements found yet — they appear once land-registry extracts are saved in Research.|Još nema neslaganja. Pojavit će se kad u Istraživanju spremite izvatke iz zemljišne knjige.
Only in the cadastre:|Samo u katastru:
Only in the land registry:|Samo u zemljišnoj knjizi:
Cadastre:|Katastar:
Land registry:|Zemljišna knjiga:
Holder|Posjednik
Share|Udio
Address|Adresa
Source|Izvor
Since|Od
People & organisations|Osobe i organizacije
Meetings & calls|Sastanci i pozivi
Documents|Dokumenti
Named places|Nazivi mjesta
meetings this month|sastanci ovaj mjesec
open next steps|otvoreni sljedeći koraci
who owns the Kučine house|tko je vlasnik kuće u Kučinama
who is the Sotheby's agent|tko je agent Sotheby'sa
the guy we met at our house in September|čovjek kojeg smo upoznali kod nas u rujnu
Ask in plain words — a name, a role, a place, a month.|Pitajte jednostavno: ime, uloga, mjesto, mjesec.
Ask… e.g. who is the Sotheby's agent, meetings at our house last month, the contract from Sotheby's|Pitajte… npr. tko je agent Sotheby'sa, sastanci kod nas prošli mjesec
Try:|Pokušajte:
Thinking…|Tražim…
how this was read|kako je pitanje shvaćeno
People and organisations|Osobe i organizacije
Meetings and calls|Sastanci i pozivi
+ Log a meeting|+ Upiši sastanak
✎ Edit|✎ Uredi
Edit|Uredi
Tied to:|Povezano s:
People here:|Prisutni:
Next:|Sljedeće:
✓ done|✓ gotovo
notes|bilješke
Notes|Bilješke
Next step:|Sljedeći korak:
Any category|Bilo koja kategorija
Organisations|Organizacije
+ New contact|+ Novi kontakt
Role · organisation|Uloga · organizacija
Category|Kategorija
Phone|Telefon
City|Grad
Last contact|Zadnji kontakt
open next steps only|samo otvoreni koraci
When|Kada
What|Što
Who|Tko
No meetings logged for this selection yet.|Za ovaj odabir još nema sastanaka.
+ Add a document link|+ Dodaj poveznicu na dokument
Add a named place|Dodaj naziv mjesta
📍 map centre|📍 sredina karte
Save place|Spremi mjesto
You say|Vi kažete
Means|Znači
No named places yet.|Još nema naziva mjesta.
Save contact|Spremi kontakt
exact time known|poznato točno vrijeme
Who was there|Tko je bio
the other side|druga strana
host / owner|domaćin / vlasnik
us|mi
observer|promatrač
+ add|+ dodaj
next step done|sljedeći korak gotov
Save document|Spremi dokument
Add a document|Dodaj dokument
Name, organisation, role, tag…|Ime, organizacija, uloga, oznaka…
Title, person, place…|Naziv, osoba, mjesto…
Title, person, kind…|Naziv, osoba, vrsta…
Call|Nazovi
Open in Google Maps|Otvori u Google kartama
State registry|Državni registar
Open the prospect file|Otvori predmet
Find a prospect, parcel or note…|Traži predmet, česticu ili bilješku…
All #|Sve #
No prospects yet — add them from the map with search or by clicking a parcel.|Još nema predmeta. Dodajte ih s karte pretragom ili dodirom na česticu.
Nothing matches.|Nema rezultata.
Prospect|Predmet
Stage|Faza
Owners on title|Vlasnici
Tasks|Zadaci
Spent / budget €|Potrošeno / proračun €
Last note|Zadnja bilješka
# heir(s) · # document(s)|Nasljednici: # · dokumenti: #
# open|# otvoreno
none|nema
⭳ Export|⭳ Izvoz
View|Prikaz
Copy link|Kopiraj poveznicu
Link copied ✓|Poveznica je kopirana ✓
#. Territory chosen|#. Odabrano područje
#. Extract read|#. Pročitan izvadak
#. Notice watch|#. Praćenje objava
#. Site visit|#. Obilazak
#. Family tree|#. Obiteljsko stablo
#. First contact|#. Prvi kontakt
#. Heir eligibility|#. Pravo nasljednika
#. Title fixing|#. Sređivanje vlasništva
#. Valuation|#. Procjena
#. Pre-contract|#. Predugovor
#. Share purchases|#. Kupnja udjela
#. Contract & registration|#. Ugovor i uknjižba
#. Tax|#. Porez
#. Consolidation|#. Okrupnjavanje
#. Exit / hold|#. Prodaja / zadržavanje
Nothing in deal stages yet. When a prospect reaches stage # (Valuation) it appears here — with its parcels, budget line and closing steps.|Još nema poslova. Kad predmet dođe do faze # (Procjena), pojavit će se ovdje s česticama, proračunom i završnim koracima.
Deal|Posao
Parcels & area|Čestice i površina
Model|Model
Market €/m²|Tržište €/m²
Offer €|Ponuda €
Spent €|Potrošeno €
Next step|Sljedeći korak
Save|Spremi
Total:|Ukupno:
← Back to Operations|← Natrag na predmete
Print dossier|Ispiši dosje
Share ledger — who owns what|Knjiga udjela: tko što posjeduje
Share ledger|Knjiga udjela
No holders recorded yet — add the first one below.|Još nema upisanih posjednika. Dodajte prvog ispod.
Number (optional)|Broj (nije obvezno)
Holder's name, exactly as the registry writes it|Ime posjednika, točno kako piše u registru
Share (e.g. #/#)|Udio (npr. #/#)
Address as written (may be historic)|Adresa kako je upisana (može biti stara)
Source: LR extract|Izvor: zk. izvadak
Source: cadastre|Izvor: katastar
Source: court notice|Izvor: sudska objava
Source: field / family|Izvor: teren / obitelj
Source: manual|Izvor: ručni unos
+ Add holder|+ Dodaj posjednika
One row per registered holder, spelled exactly as the register spells them. The bar shows how much of the land is known, contacted, and agreed — the buying trigger is agreed = #%. Rows are matched to real people automatically when the name is unambiguous; otherwise link a suggestion below the row.|Jedan redak po upisanom posjedniku, napisan točno kao u registru. Traka pokazuje koliki je dio zemljišta poznat, kontaktiran i dogovoren; kupnja počinje kad je dogovoreno #%. Upisi se sami povezuju s osobama kad je ime jednoznačno; inače odaberite prijedlog ispod retka.
Heirs & contacts|Nasljednici i kontakti
No heirs recorded yet — add the first below.|Još nema nasljednika. Dodajte prvog ispod.
Relation (e.g. grandson of owner)|Srodstvo (npr. unuk vlasnika)
Country|Država
Language (hr/de/en…)|Jezik (hr/de/en…)
Phone or email|Telefon ili e-pošta
POA: none|Punomoć: nema
POA: requested|Punomoć: zatražena
POA: signed|Punomoć: potpisana
POA: apostilled|Punomoć: s apostilom
Consent: unknown|Pristanak: nepoznat
Interested|Zainteresiran
Agreed|Pristao
Declined|Odbio
+ Add heir|+ Dodaj nasljednika
First-contact letter (the pledge)|Pismo za prvi kontakt (obećanje)
Heir's name (e.g. Ivan)|Ime nasljednika (npr. Ivan)
Generate|Sastavi
Copy letter|Kopiraj pismo
The letter appears here…|Pismo se pojavljuje ovdje…
Vault is empty — upload the first extract or power of attorney below.|Nema dokumenata. Ispod učitajte prvi izvadak ili punomoć.
Upload to vault|Učitaj dokument
Extracts, powers of attorney, pre-contracts. Private storage; links expire after an hour. # MB per file.|Izvaci, punomoći, predugovori. Privatna pohrana; poveznice vrijede sat vremena. Do # MB po datoteci.
Contacts & meetings|Kontakti i sastanci
+ Log a meeting about this prospect|+ Upiši sastanak o ovom predmetu
Everyone tied to this prospect — owners, heirs, brokers, lawyers — and every meeting logged here. Open a name for the full card.|Svi povezani s ovim predmetom (vlasnici, nasljednici, posrednici, odvjetnici) i svi upisani sastanci. Dodirnite ime za cijelu karticu.
Nobody linked yet — log the first meeting below.|Još nitko nije povezan. Upišite prvi sastanak ispod.
Saving…|Spremanje…
Loading plots…|Učitavanje čestica…
saving…|spremanje…
Saved ✓|Spremljeno ✓
saved ✓|spremljeno ✓
stored ✓|spremljeno ✓
Up to date ✓|Podaci su osvježeni ✓
Save failed:|Spremanje nije uspjelo:
failed:|nije uspjelo:
Lookup failed:|Pretraga nije uspjela:
Stage change failed:|Promjena faze nije uspjela:
Could not save the site:|Lokacija nije spremljena:
Could not save the prospect:|Predmet nije spremljen:
Could not load documents:|Dokumenti se nisu učitali:
Could not load heirs:|Nasljednici se nisu učitali:
Could not load the ledger:|Knjiga udjela nije se učitala:
Parcel|Čestica
parcel|čestica
Parcel #|Čestica #
Parcel #/#|Čestica #/#
Not researched yet|Još nije istraženo
Google Maps|Google karte
Land registry|Zemljišna knjiga
Registry: this parcel|Registar: ova čestica
+ Add to Djedovina|+ Dodaj u Djedovinu
◫ Start a site|◫ Započni lokaciju
Searching…|Tražim…
Nothing found — try adding the town, e.g. "…, Split".|Nema rezultata. Dodajte mjesto, npr. "…, Split".
Parcel not loaded here yet — it can still be saved as a pin.|Čestica ovdje još nije učitana. Možete spremiti točku.
On parcel|Na čestici
Buy|Kupnja
Rent|Najam
Everything|Sve
Homes|Domovi
Land|Zemljište
Homes for sale: middle asking price|Domovi na prodaju: srednja tražena cijena
Street, area, type or agency|Ulica, kvart, vrsta ili agencija
Search listings|Traži oglase
Town|Mjesto
All towns|Sva mjesta
All types|Sve vrste
Type|Vrsta
Min €|Od €
Max €|Do €
Min m²|Od m²
Any rooms|Bilo koliko soba
#+ rooms|#+ soba
Price cut|Snižena cijena
Has a location|Ima lokaciju
♥ Saved|♥ Spremljeno
More filters|Više filtara
Clear filters|Očisti filtre
Newest first|Najnovije
Lowest price|Najniža cijena
Highest price|Najviša cijena
Lowest € per m²|Najniža cijena po m²
Largest first|Najveće
Sort|Poredaj
Photos|Slike
Table|Tablica
Prices|Cijene
# listings|Oglasa: #
# listing|# oglas
To rent|Za najam
Sale|Prodaja
No photo|Nema slike
Open advert|Otvori oglas
Open the advert|Otvori oglas
Find the plot|Pronađi česticu
Show area on map|Prikaži područje na karti
Show on map|Prikaži na karti
a month|mjesečno
Price on request|Cijena na upit
Price|Cijena
Size|Veličina
Rooms|Sobe
Adverts|Oglasi
Loading listings…|Učitavanje oglasa…
Nothing matches these filters.|Nema oglasa za ove filtre.
Show more (# left)|Prikaži još (preostalo #)
Try again|Pokušaj ponovno
Plot under this pin|Čestica ispod točke
Test as a site|Isprobaj kao lokaciju
Looking up the plot…|Tražim česticu…
No plot of ours under this pin.|Ispod ove točke nema naše čestice.
Size matches the advert|Površina odgovara oglasu
Make it a prospect|Napravi predmet
Make it a prospect anyway|Ipak napravi predmet
Open the prospect|Otvori predmet
Pin placed by the advertiser: it can be off by a few houses.|Točku je postavio oglašivač: može odstupati za nekoliko kuća.
The advert gives only the area, not the address. The ring marks the middle of the area, not the property.|Oglas navodi samo područje, ne adresu. Krug označava sredinu područja, ne nekretninu.
Open the card|Otvori karticu
History: what happened and what changed|Povijest: što se dogodilo i što se promijenilo
Nothing recorded yet.|Još ništa nije zabilježeno.
Land registry|Zemljišna knjiga
Cadastre last read|Katastar zadnje pročitan
Registered owner (land registry)|Upisani vlasnik (zemljišna knjiga)
Listed in the cadastre|Upisan u katastru
Court and land-registry cases|Sudski i zemljišnoknjižni predmeti
folio not read yet|uložak još nije pročitan
none linked|nije povezano
Register|Registar
Changed|Promjena
Approximate: this is the building's address. The exact plot is not confirmed.|Približno: ovo je adresa zgrade. Točna čestica nije potvrđena.
Approximate: the advertiser placed this pin without a street number. It can be several hundred metres off.|Približno: oglašivač je postavio točku bez kućnog broja. Može odstupati nekoliko stotina metara.
Next here (# of #)|Sljedeći ovdje (# od #)
Flat|Stan
House|Kuća
Terraced house|Kuća u nizu
Villa|Vila
Building land|Građevinsko zemljište
Farm land|Poljoprivredno zemljište
Hotel|Hotel
Show prices on the map|Prikaži cijene na karti
Homes for sale: middle asking price €# per m²|Domovi na prodaju: srednja tražena cijena # €/m²
Land for sale: middle asking price €# per m²|Zemljište na prodaju: srednja tražena cijena # €/m²
Flat for sale: middle asking price €# per m²|Stanovi na prodaju: srednja tražena cijena # €/m²
House for sale: middle asking price €# per m²|Kuće na prodaju: srednja tražena cijena # €/m²
Lower|Niže
Higher €/m²|Više €/m²
Hide area prices|Sakrij cijene po područjima
From # adverts. The bar runs from the lower to the upper quarter of prices; the mark is the middle.|Iz # oglasa. Traka ide od donje do gornje četvrtine cijena; oznaka je sredina.
# adverts|Oglasa: #
Too few adverts with a price and a size to compare areas. Clear some filters.|Premalo oglasa s cijenom i površinom za usporedbu. Uklonite neki filtar.
Features|Mogućnosti
Show me|Pokaži mi
Show me →|Pokaži mi →
How:|Kako:
Start the guided tour|Pokreni vodič
← Back|← Natrag
Next →|Dalje →
Done|Gotovo
Finish|Kraj
On this device|Na ovom uređaju
Turn on for this device|Uključi na ovom uređaju
Turn off for this device|Isključi na ovom uređaju
Send me a test|Pošalji probnu obavijest
What to tell me about|O čemu me obavijestiti
New court notices on our parcels|Nove sudske objave za naše čestice
Court deadlines, 7 days and 1 day before|Sudski rokovi, 7 dana i 1 dan prije
Owner changes on watched items|Promjene vlasnika na praćenim stavkama
Next steps due today|Koraci koji dospijevaju danas
Work by the team (stages, prospects, meetings)|Rad tima (faze, predmeti, sastanci)
Shared site drafts|Zajedničke skice lokacija
Morning summary at|Jutarnji sažetak u
What is new|Što je novo
Show changes in this list|Prikaži promjene na ovom popisu
Other devices|Drugi uređaji
Turn off|Isključi
Log in with your own email address to get notifications on this device.|Za obavijesti na ovom uređaju prijavite se svojom adresom e-pošte.
Notifications could not be loaded. Close this panel and open it again.|Obavijesti se nisu učitale. Zatvorite ovu ploču i otvorite je ponovno.
To get notifications on this iPhone or iPad:|Za obavijesti na ovom iPhoneu ili iPadu:
Tap Share|Dodirnite Dijeli
Tap Add to Home Screen|Dodirnite Dodaj na početni zaslon
Open Djedovina from the Home Screen|Otvorite Djedovinu s početnog zaslona
Open the bell and turn them on|Otvorite zvono i uključite ih
This browser cannot receive notifications. Use Chrome, Edge, Firefox or Safari.|Ovaj preglednik ne može primati obavijesti. Upotrijebite Chrome, Edge, Firefox ili Safari.
This browser is blocking notifications from Djedovina. Allow them in the browser's settings for this site, then reload.|Preglednik blokira obavijesti Djedovine. Dopustite ih u postavkama preglednika za ovu stranicu pa je osvježite.
The sender is starting for the first time. Try again in five minutes.|Slanje se prvi put pokreće. Pokušajte ponovno za pet minuta.
Notifications are on for this device ✓|Obavijesti su uključene na ovom uređaju ✓
Notifications are off for this device.|Obavijesti su isključene na ovom uređaju.
Lock your phone now. The test arrives in about 8 seconds.|Sada zaključajte telefon. Probna obavijest stiže za oko 8 sekundi.
Arrived. The device confirmed it at|Stiglo je. Uređaj je to potvrdio u
Sent, but the device has not confirmed it yet.|Poslano, ali uređaj to još nije potvrdio.
Notifications are switched off for Djedovina. Open the iPhone Settings, Notifications, Djedovina, and allow them.|Obavijesti za Djedovinu su isključene. Otvorite Postavke iPhonea, Obavijesti, Djedovina i dopustite ih.
Notifications are switched off for Djedovina. Open the phone's Settings, Apps, Djedovina (or your browser), Notifications, and allow them.|Obavijesti za Djedovinu su isključene. Otvorite Postavke telefona, Aplikacije, Djedovina (ili preglednik), Obavijesti i dopustite ih.
Not now|Ne sada
Put Djedovina on your Home Screen|Dodajte Djedovinu na početni zaslon
Then it can tell you about court notices and deadlines, also when the phone is locked.|Tada vam može javiti sudske objave i rokove, i kad je telefon zaključan.
Install Djedovina first|Najprije instalirajte Djedovinu
Open the browser menu|Otvorite izbornik preglednika
Tap Install app or Add to Home screen|Dodirnite Instaliraj aplikaciju ili Dodaj na početni zaslon
Install|Instaliraj
Notifications are blocked|Obavijesti su blokirane
Get told about court notices and deadlines|Primajte vijesti o sudskim objavama i rokovima
Also when the phone is locked. You choose what in the bell.|I kad je telefon zaključan. Što želite primati birate u zvonu.
Allow notifications|Dopusti obavijesti
Saved ✓|Spremljeno ✓
That did not work:|Nije uspjelo:
Not saved: your colleague's version was kept|Nije spremljeno: zadržana je verzija vašeg kolege
# deal(s)|Poslova: #
Farm|Imanje
undecided|neodlučeno
Land (type not stated)|Zemljište (vrsta nije navedena)
(# live)|(aktualno: #)
Hrvatski|Hrvatski
`;
const HR = new Map(), HR_PRE = [];
if (LANG === "hr") {
  for (const l of HR_LINES.trim().split("\n")) { const i = l.lastIndexOf("|"); const k = l.slice(0, i), v = l.slice(i + 1); HR.set(k, v); if (k.endsWith(":")) HR_PRE.push([k, v]); }
  // numbers and dates follow the language too
  for (const P of [Number.prototype, Date.prototype]) for (const f of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]) {
    const o = P[f]; if (o) P[f] = function (l, ...a) { return o.call(this, !l || /^en/.test(l) ? "hr-HR" : l, ...a); };
  }
}
const NUM = /\d[\d.,]*\d|\d/g;
function hrPhrase(t) {
  if (HR.has(t)) return HR.get(t);
  const nums = t.match(NUM);
  if (nums) { const v = HR.get(t.replace(NUM, "#")); if (v != null) { let i = 0; return v.replace(/#/g, () => nums[i++] ?? ""); } }
  return null;
}
function tr(s) {
  const t = s.trim(); if (!t || LANG !== "hr" || !/[a-z]/i.test(t)) return s;
  let v = hrPhrase(t.replace(/\s+/g, " "));
  if (v == null) for (const sep of [" · ", ", "]) if (v == null && t.includes(sep)) { const ps = t.split(sep), out = ps.map(p => hrPhrase(p.trim())); if (out.some(x => x != null)) v = ps.map((p, i) => out[i] ?? p).join(sep); }
  if (v == null) for (const [k, x] of HR_PRE) if (t.startsWith(k)) { v = x + t.slice(k.length); break; }
  return v == null ? s : s.replace(t, () => v);
}
if (LANG === "hr") {
  document.documentElement.lang = "hr";
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/, ATTR = ["placeholder", "title", "aria-label"];
  const text = n => { if (n.parentElement && !SKIP.test(n.parentElement.tagName) && !n.parentElement.closest("[data-asis]")) { const v = tr(n.data); if (v !== n.data) n.data = v; } };
  const attrs = el => { for (const a of ATTR) { const s = el.getAttribute(a); if (s) { const v = tr(s); if (v !== s) el.setAttribute(a, v); } } };
  const walk = r => { if (r.nodeType === 3) return text(r); if (r.nodeType !== 1 || SKIP.test(r.tagName)) return; attrs(r); const w = document.createTreeWalker(r, 5); while (w.nextNode()) w.currentNode.nodeType === 3 ? text(w.currentNode) : attrs(w.currentNode); };
  walk(document.body);
  new MutationObserver(ms => { for (const m of ms) if (m.type === "characterData") text(m.target); else if (m.type === "attributes") attrs(m.target); else m.addedNodes.forEach(walk); })
    .observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
}
function setLang(l) { try { localStorage.setItem("dj-lang", l); } catch (e) {} location.reload(); }

/* the page notes and the feature guide are whole texts, written in Croatian rather than looked up */
const HR_NOTES = {
  researchView: "Nepročitane čestice, najprije one prikladne veličine. Otvorite portal zemljišnih knjiga, pročitajte list B i upišite vlasnike, jednog po retku: <b>ime | udio | oznake</b> (no-oib, deceased, abroad). Upišite broj zemljišnoknjižnog uloška, ne posjedovnog lista. Spremanje bilježi uložak, povezuje ga s česticom i osvježava boje, filtre i ocjene na karti.",
  peopleView: "Svi upisani posjednici iz katastra i vaših izvadaka, jedan redak po osobi, najveći posjed prvi. „Površina u posjedu” zbroj je njihovih udjela na svim listovima i ulošcima. Tražite po imenu, adresi ili <b>broju čestice</b> (odaberite i općinu, jer se brojevi ponavljaju). Dodirnite ime za listove i čestice; ⚑ dodaje česticu u predmete.",
  activityView: "Nakon prvog čitanja svaka se čestica ponovno čita otprilike svaka dva tjedna. Kad se promijene posjednici (završena ostavina, prodan udio, ispravljeno ime), promjena se ovdje pojavi sa stanjem prije i poslije. Pratite list, uložak, česticu ili osobu (👁) i javit će vam se zvono.",
  contactsView: "Posrednici, vlasnici, nasljednici, odvjetnici, bilježnici, službenici: jedna kartica po osobi ili organizaciji, povezana s česticama, predmetima i ulošcima, sa svim sastancima, pozivima i dokumentima. <b>Pitajte</b> jednostavno, na primjer: <i>who is the Sotheby's agent</i>. Pitanja zasad najbolje razumije na engleskom.",
  helpView: "Radni alat Djedovine, od prve čestice na karti do potpisanog ugovora. Svaka kartica kaže čemu nešto služi i kako se koristi.",
  opsView: "Svi predmeti, u svakoj fazi. Fazu mijenjate ovdje i promjena se sama bilježi. 📍 vodi na kartu. Dodirnite naziv predmeta za nasljednike, pisma i dokumente.",
  salesView: "Predmeti od procjene (faza 9) do prodaje (faza 15). Upišite tržišnu cijenu po m² i ponudu za svaki posao; svako se spremanje bilježi.",
  alertsSide: "Svaka promjena predmeta, kontakata, zadataka i vlasnika bilježi se u bazi. Ovdje vidite što se dogodilo od zadnjeg pregleda."
};
const HR_FEATURES = [
  ["Danas", "Početni zaslon: sljedeći koraci, sudski rokovi, tijek predmeta, najbolji listovi, promjene u registrima i stanje podataka.", "Dodirnite bilo koji redak da ga otvorite."],
  ["Lokacije: spajanje čestica", "Dodirnite susjedne čestice i vidite ih kao jednu lokaciju: ukupna površina, dodiruju li se, koliko je gradivo i koliko najviše možete platiti za željenu dobit.", "Lokacije, Nova lokacija. Spremite skicu ili dodajte u Predmete."],
  ["Karta cijelog područja", "Sve dosad pročitane čestice, od ruba Kaštela preko Splita, Solina, Klisa i Podstrane do Visa. Dodirnite česticu za površinu, vlasnike i poveznice.", "Pomičite i približavajte; Filtri sužavaju prikaz po općini, fazi, veličini i namjeni."],
  ["Pretraga: adrese, zgrade, čestice", "Jedno polje za naše čestice (npr. 1924/4), državni registar adresa, zgrade, tvrtke i OpenStreetMap.", "Upišite i pričekajte trenutak. Dodirnite rezultat za prikaz na karti; ⚑ ga dodaje u predmete."],
  ["Odabir područja", "Nacrtajte pravokutnik i sve čestice u njemu postaju jedan predmet.", "Pritisnite Odaberi područje, povucite po karti i upišite naziv."],
  ["Red za istraživanje", "Nepročitane čestice. Otvorite portal zemljišnih knjiga, pročitajte list B i upišite vlasnike i broj uloška.", "Jedan vlasnik po retku: ime | udio | oznake."],
  ["Osobe: registar", "Svi upisani posjednici, jedan redak po osobi, najveći posjed prvi. Imena se prepoznaju i kad su različito napisana.", "Tražite po imenu, adresi ili broju čestice."],
  ["Obitelji", "Skupine istog prezimena po općini, s česticama i površinom. Jedan obiteljski sastanak može zamijeniti dvadeset pisama.", "Dodirnite obitelj za popis osoba."],
  ["Najbolji listovi", "Posjedovni listovi poredani po prilici: veličina, usitnjenost, namjena, vjerojatno pokojni ili odseljeni posjednici.", "Otvorite povijest lista, pratite ga ili ga otvorite u registru."],
  ["Provjera osoba", "Upisi koje sustav nije mogao sam povezati s jednom osobom.", "Odaberite prijedlog ili napravite novu osobu."],
  ["Knjiga udjela", "Za svaki list i uložak: posjednici, udjeli i izvor, te traka poznato / kontaktirano / dogovoreno.", "Predmeti, zatim naziv predmeta."],
  ["Promjene u registrima", "Čestice se ponovno čitaju otprilike svaka dva tjedna. Promjena posjednika pojavi se ovdje sa stanjem prije i poslije.", "Filtrirajte po općini i razdoblju. 👁 uključuje praćenje."],
  ["Potraži list ili uložak", "Cijela povijest: čestice, sadašnji i bivši posjednici i sve promjene.", "Upišite broj i odaberite općinu. Za zemljišnoknjižni uložak ispred broja upišite ZK."],
  ["Praćenja", "Sve što pratite, sa zadnjom promjenom.", "Praćenje prekidate s popisa."],
  ["Katastar i zemljišna knjiga", "Čestice na kojima se posjednici i vlasnici ne podudaraju.", "Pojavljuju se kako spremate izvatke."],
  ["Predmeti i poslovi", "Petnaest faza, od odabranog područja do prodaje.", "Fazu mijenjate u popisu; promjena se bilježi."],
  ["Pisma i dokumenti", "Pisma za prvi kontakt na hrvatskom, engleskom, njemačkom i talijanskom te privatna pohrana dokumenata.", "Unutar predmeta."],
  ["Terenski dosje", "Jedna stranica za ispis prije posjeta obitelji: čestice, posjednici, udjeli, nasljednici i mjesto za bilješke.", "Otvorite predmet, zatim Ispiši dosje."],
  ["Kontakti", "Jedna kartica po osobi ili organizaciji, sa svime s čim je povezana.", "Kontakti, + Novi kontakt ili + Upiši sastanak."],
  ["Pitaj", "Postavite pitanje o osobi, mjestu ili sastanku i dobijete karticu sa sastancima i dokumentima.", "Pitaj na vrhu zaslona. Zasad najbolje na engleskom."],
  ["Sudske objave", "Ostavine i ispravni postupci sa sudova, povezani s česticama, s brojem dana do roka.", "Izbornik, Sudske objave; plavi krugovi na karti."],
  ["Obavijesti", "Zvono pokazuje promjene od zadnjeg pregleda. Telefon ili računalo mogu vam javiti i kad je aplikacija zatvorena.", "Otvorite zvono i uključite ga na ovom uređaju. Na iPhoneu najprije dodajte aplikaciju na početni zaslon."],
  ["Domovi i zemljište na prodaju", "Oglasi s portala, sa slikama, filtrima i poveznicom na svaki oglas. Oglas za zemljište može postati predmet.", "Prodaja i najam. Pritisnite Pronađi česticu, provjerite površinu, zatim Napravi predmet."],
  ["Karta cijena", "Srednja tražena cijena po m² u svakom dijelu grada, na popisu i na karti.", "Prodaja i najam, Cijene. Dodirnite redak za oglase."],
  ["Računi, boje i jezik", "Svatko ima svoj račun; vlasnici odobravaju adrese. Svijetle ili tamne boje, hrvatski ili engleski.", "Izbornik."]
];
if (LANG === "hr") for (const [id, h] of Object.entries(HR_NOTES)) { const p = document.querySelector(id === "alertsSide" ? "#alertsSide > p.muted" : `#${id} > .sub`); if (p) { const b = p.querySelector("button"); p.innerHTML = h + " "; p.dataset.asis = ""; if (b) p.append(b); } }
