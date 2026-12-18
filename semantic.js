'use strict';
// The same feature extraction is used to train the local LSA index and to
// project a query into it. Each row bridges common study terms across languages.
const Semantic=(()=>{
  const topics=[
    'לגני לגן גן jardin garden legani lagani',
    'דידן נצח נצחון ניצחון נצחו victory victoire didan',
    'תפלה תפילה תפילות תפלות להתפלל תפלת תפילת דאַווענען דאווענען prier priere prieres prayer prayers praying tefila tefilah',
    'אהבה אהבת ואהבת לאהוב ליבשאפט amour aimer love ahava',
    'יראה יראת פחד מורא crainte peur fear awe yirah',
    'תשובה לשוב חרטה repentir repentance techouva teshuva',
    'התקשרות קשר התקשרותו contact connexion lien connection attachement',
    'תכלית מטרה כוונה כוונת but purpose objectif finalite intention',
    'חיים חי חיות לעבן vie vivre life vitality',
    'נשיא נשיאים נשיאי נשיאות מנהיגות dirigeants chefs leadership leaders',
    'דירה בית ביתו maison house home',
    'לוחות ברית alliance tablets tables',
    'מוח מוחין שכל השכל esprit cerveau spirit mind brain',
    'בהמית הבהמית נפשבהמית animal animale instincts instinct',
    'תורה תורת התורה torah tora',
    'לימוד למוד לומד ללמוד לומדים לערנען etude etudier apprendre study learning learn',
    'חכמה חכמת חכם sagesse wisdom chochma',
    'דעת ידיעה connaissance knowledge daat',
    'בינה הבנה הבנת השגה שכל comprendre comprehension intellect understanding',
    'התבוננות להתבונן contemplation meditation mediter',
    'אמונה מאמין להאמין foi croire faith belief emouna emunah',
    'בטחון לבטוח confiance trust bitachon',
    'נפש נפשות נשמה נשמת נשמות נשמתו ame ames soul souls nechama neshama',
    'גוף גופו גופני corps body physical',
    'שמחה בשמחה שמחת לשמוח פרייד joie joyeux bonheur joy happiness simcha',
    'עצבות צער tristesse sadness peine',
    'ענוה שפלות ענו humility humilite',
    'ביטול בטול התבטלות בטל להתבטל effacement annulation abnegation nullification bittul bitoul',
    'מסירות מסירת מסירתם מסנ מסינ התמסרות sacrifice devouement dedication',
    'אחד אחדות אחדותו יחוד ייחוד unity unite unicite yichud',
    'אלקות אלוקות אלקי אלוקי אלקית אלקים הקבה השם הוי אלוקית dieu divin divine god godliness',
    'עצמות עצמותו מהות essence essentiel',
    'שכינה שכינתו presence shechina chekhina shechinah',
    'אור אורות הארה להאיר מאיר ליכט lumiere lumieres eclairer light lights',
    'אינסוף אואס אוס אינס infinite infinity infini',
    'חשך חושך חשוכא פינצטערניש obscurite tenebres darkness',
    'צמצום הצמצום הסתלקות tsimtsoum tzimtzum contraction retrait',
    'בריאה נבראים לברוא ברא נברא התהוות creation creer creates creatures',
    'העלם הסתר מכוסה cache voile dissimulation concealment hidden',
    'גילוי גלוי התגלות להתגלות revelation reveler revealed',
    'דירה בתחתונים תחתונים dwelling demeure habitation residence',
    'משכן מקדש מקדשו היכל המקדש temple sanctuaire tabernacle sanctuary michkan mishkan',
    'קדושה קדש קודש קדוש קדושת saintete saint holy holiness',
    'עולם עולמות עוהז וועלט monde mondes world worlds',
    'גשמי גשמית גשמיות גשמיים חומר חומרי materiel materialite material',
    'רוחני רוחניות רוחנית spiritual spiritualite spirituel',
    'עבודה עבודת עבודתו לעבוד עובד service servir avoda avodah worship',
    'מצוה מצות מצוות מצוה מצוותיו commandement commandements commandments mitzvah mitsva mitsvot mitzvot',
    'צדקה צדקות חסד donner charite generosite charity tsedaka tzedakah',
    'חסד חסדים bonte kindness chesed',
    'גבורה גבורות דין rigueur justice judgement gevurah',
    'רחמים רחמנות compassion misericorde pity',
    'שכל מחשבה מחשבת penser pensee thought thinking',
    'מידות מדות הרגש רגש emotions sentiments traits',
    'לב לבו לבבות coeur heart',
    'רצון רצונו חפץ volonte desir desire will',
    'תענוג עונג הנאה plaisir pleasure delight',
    'דיבור דבור לדבר דיבורים parole parler speech words',
    'מעשה עשיה לעשות בפועל action actes agir deeds doing',
    'אותיות אות lettres letters alphabet',
    'שם שמות שמו השם נעמען nom noms name names',
    'יהודי יהודים ישראל איד אידן juif juifs israel jew jewish jews',
    'צדיק צדיקים tsadik juste righteous tzaddik',
    'רבי רבינו אדמור נשיא מנהיג rebbe rabbi leader',
    'חסידות חסיד חסידים דאח chassidout hassidout hassidisme chassidus chassidim',
    'ספר ספרים ספרי ספריו ספריה ספריית ספרייתו ספריית הספרים ביכער livre livres bibliotheque library books book sefarim',
    'נצחון ניצחון נצח נצחו מנצח victoire victory triumph',
    'מלחמה מלחמת מלחמות guerre combat war battle',
    'צבא צבאות חיילים צבאותיו armée soldats army soldiers',
    'אוצר אוצרות treasures tresors richesses אוצרו אוצרותיו tresor treasure',
    'מלך מלכים מלכו roi king royal',
    'מלכות מלכותו מלוכה royaume royaute kingship kingdom malchout malchut',
    'גאולה גאולת נגאל גואל לגאול delivrance redemption liberation geoula geulah',
    'משיח משיחנו משיחא messie messiah machiah moshiach',
    'גלות גולה exile exil galout galut',
    'יציאת מצרים ממצרים egypte exode egypt exodus',
    'אחדות אהבתישראל prochain entraide solidarity solidarite',
    'שלום paix peace shalom',
    'תינוקות ילדים ילדי תלמידים חינוך לחנך חנוך קינדר education enfants enfant children child students',
    'נשים אשה בנות femme femmes women woman',
    'חנוכה חנכה חנוכת hanouka hanoucca hanukkah chanukah chanuka hanukka',
    'נר נרות מנורה להדליק הדלקת ליכט bougie bougies allumage allumer lampes candles lighting menorah',
    'שמן שמנים huile oil',
    'נס נסים ניסים ניסי miracle miracles',
    'שבת שב״ק שבתות shabbat chabbat shabbos sabbath',
    'יום ימים זמן temps time jours days',
    'תענית צום לצום jeune jeuner fast fasting',
    'טבת tevet teves teveth',
    'שבט shevat chevat shvat',
    'ויגש vayigach vayigash',
    'ויחי vayehi vayechi',
    'יוסף joseph yosef yossef',
    'יהודה judah yehuda yehouda',
    'יעקב jacob yaakov',
    'משה moses moise moshe moche',
    'אברהם abraham avraham',
    'הסתלקות הילולא יארצייט deces anniversaire yahrzeit hiloula',
    'שטות שטותא folie foolishness',
    'אתכפיא לכפות subjugation maitrise iskafya',
    'אתהפכא להפוך הפיכת transformation transformer ishapcha'
  ];
  function norm(s) {
    return s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'');
  }
  const phrases=s=>s.split(/[\s־–—-]+/u).map(norm).filter(Boolean);
  const lexicon=new Map();
  topics.forEach((row,i)=>{
    for (const word of phrases(row)) {
      if(!lexicon.has(word)) lexicon.set(word,new Set());
      lexicon.get(word).add(':'+i);
    }
  });
  const stop=new Set(phrases('את על לא כי אם מן עם של זה הוא היא הם או גם כל אשר רק כמו כו עי והנה ועל אבל אז אין און דער די פון דעם איז א צו און אין וואס ווי דעם עס זיך דאס אז ניט'));
  function features(word) {
    if(word.length<2 || stop.has(word)) return [];
    const result=[word];
    if(lexicon.has(word)) result.push(...lexicon.get(word));
    else if(/^[ובכלמהש][א-ת]{3,}$/.test(word)) {
      const stem=word.slice(1);
      if(!stop.has(stem)) result.push(stem);
      const found=lexicon.get(stem) || (/^[הבלמשכ]/.test(stem) && lexicon.get(stem.slice(1)));
      if(found) result.push(...found);
    }
    return result;
  }
  function vector(encoded) {
    const bytes=atob(encoded), v=new Int8Array(bytes.length);
    for(let i=0;i<v.length;i++) v[i]=bytes.charCodeAt(i);
    return v;
  }
  function create(index) {
    const vocab=new Map(index.terms.map(([term,idf,code])=>[term,{idf,code}]));
    const passages=index.passages.map(([book,chapter,key,start,pdf,text,offsets,breaks,encoded])=>{
      const words=text.split(' '), normalized=words.map(norm);
      const positions=[], parts=[];
      for(const [i,w] of words.entries()) for(const part of phrases(w)) {
        positions.push(i);
        parts.push(part);
      }
      return {book,chapter,key,start,pdf,words,offsets,breaks,positions,line:parts.join(' '),
        vector:vector(encoded),sets:normalized.map(features)};
    });
    function search(input,book,exact=false) {
      const query=phrases(input);
      if(!query.length) return [];
      const literal=query.join(' '), terms=new Set(query.flatMap(features));
      const q=new Float32Array(index.dim);
      for(const term of terms) {
        const entry=vocab.get(term);
        if(!entry) continue;
        const v=vector(entry.code);
        for(let i=0;i<q.length;i++) q[i]+=entry.idf*v[i];
      }
      const length=Math.hypot(...q)*127;
      const results=[];
      for (const p of passages) {
        if(book && p.book!==book) continue;
        const match=p.line.indexOf(literal);
        if(exact && match<0) continue;
        let similarity=0, best=-1, at=0;
        if(!exact && length) {
          for(let i=0;i<q.length;i++) similarity+=q[i]*p.vector[i];
          similarity/=length;
        }
        // Keep every matching interval in the original word coordinates.
        // Punctuation can disappear and a maqaf can split a single printed word.
        const spans=[];
        function addSpan(start,end) {
          const last=spans.at(-1);
          if(last && start<last.end) last.end=Math.max(last.end,end);
          else spans.push({start,end});
        }
        const found=new Set();
        for(let j=0;j<p.sets.length;j++) {
          const hits=p.sets[j].filter(t=>terms.has(t));
          let weight=0;
          for(const t of hits) {
            found.add(t);
            weight+=t[0]===':'?1:2;
          }
          if(match<0 && weight) addSpan(j,j+1);
          if(weight>best) {best=weight;at=j;}
        }
        if(match<0 && !found.size && similarity<.43) continue;
        for(let pos=match;pos>=0;pos=p.line.indexOf(literal,pos+1)) {
          const first=p.line.slice(0,pos).split(' ').length-1;
          addSpan(p.positions[first],p.positions[first+query.length-1]+1);
        }
        if(match>=0) at=spans[0].start;
        const offset=p.offsets?.[at] ?? p.start+at;
        const pdf=p.breaks.filter(([i])=>i<=at).at(-1)?.[1] ?? p.pdf;
        const score=(match>=0?3:0)+found.size/Math.max(1,terms.size)+similarity;
        results.push({p,at,offset,pdf,score,literal:match>=0,spans});
      }
      results.sort((a,b)=>b.score-a.score);
      const seen=new Set();
      return results.filter(({p,offset})=>{
        const key=[p.book,p.chapter,p.key,offset].join('/');
        if(seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    return search;
  }
  return {features,norm,create};
})();
if(typeof module!=='undefined') module.exports=Semantic;
