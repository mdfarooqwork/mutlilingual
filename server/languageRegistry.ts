import type { EmotionLabel } from './types.ts';

export interface LanguagePhraseRule {
  phrase: string;
  score: number;
  polarity: 'positive' | 'neutral' | 'negative';
}

export interface LanguagePackConfig {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  rtl: boolean;
  noSpaceSegmentation: boolean;
  group: 'core' | 'indic' | 'international' | 'code_mixed';
  clauseMarkers: string[];
  langMarkers: string[];
  aspectKeywords: Record<string, string[]>;
  positiveWords: Record<string, number>;
  negativeWords: Record<string, number>;
  neutralWords: string[];
  negations: string[];
  postNegations?: string[];
  intensifiers: Record<string, number>;
  diminishers: Record<string, number>;
  phrases: LanguagePhraseRule[];
  emotionCues: Partial<Record<Exclude<EmotionLabel, 'Unknown'>, string[]>>;
}

export interface PublicLanguageMeta {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  rtl: boolean;
  group: 'core' | 'indic' | 'international' | 'code_mixed';
}

// ---------------------------------------------------------------------------
// Core + Indic registry metadata (lexicons live in server/nlpEngine.ts)
// ---------------------------------------------------------------------------
export const CORE_AND_INDIC_LANGUAGES: PublicLanguageMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English', script: 'Latin', rtl: false, group: 'core' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari', rtl: false, group: 'indic' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu', rtl: false, group: 'indic' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil', rtl: false, group: 'indic' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada', rtl: false, group: 'indic' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam', rtl: false, group: 'indic' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', script: 'Devanagari', rtl: false, group: 'indic' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', script: 'Bengali', rtl: false, group: 'indic' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', script: 'Arabic', rtl: true, group: 'indic' },
  { code: 'hi-en', name: 'Hinglish (Mixed)', nativeName: 'Hinglish', script: 'Latin', rtl: false, group: 'code_mixed' },
  { code: 'te-en', name: 'Telugu-English (Mixed)', nativeName: 'Tenglish', script: 'Latin', rtl: false, group: 'code_mixed' },
  { code: 'ta-en', name: 'Tamil-English (Tanglish)', nativeName: 'Tanglish', script: 'Latin', rtl: false, group: 'code_mixed' },
  { code: 'kn-en', name: 'Kannada-English (Mixed)', nativeName: 'Kanglish', script: 'Latin', rtl: false, group: 'code_mixed' },
  { code: 'ml-en', name: 'Malayalam-English (Mixed)', nativeName: 'Manglish', script: 'Latin', rtl: false, group: 'code_mixed' },
];

// ---------------------------------------------------------------------------
// 7 International Language Packs (es, fr, de, pt, ar, zh, ja)
// Single config-driven source of truth!
// ---------------------------------------------------------------------------
export const INTERNATIONAL_LANGUAGE_PACKS: LanguagePackConfig[] = [
  // ========================= SPANISH (es) =========================
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    script: 'Latin',
    rtl: false,
    noSpaceSegmentation: false,
    group: 'international',
    clauseMarkers: ['pero', 'sin embargo', 'aunque', 'mientras que', 'excepto'],
    langMarkers: ['el', 'la', 'los', 'las', 'un', 'una', 'muy', 'mucho', 'pero', 'está', 'esta', 'con', 'para', 'por', 'que', 'se', 'batería', 'cámara', 'pantalla', 'calidad', 'precio', 'teléfono', 'sonido', 'rendimiento', 'entrega', 'servicio', 'excelente', 'mala', 'malo', 'buena', 'bueno', 'rápido', 'lento', 'promedio', 'nada', 'especial', 'calienta', 'durante', 'dura', 'no', 'es', 'todo', 'y', 'del', 'mi', 'su', 'producto', 'perfecto', 'perfecta', 'recomiendo', 'fue', 'llegó', 'comida', 'habitación'],
    aspectKeywords: {
      Display: ['pantalla', 'brillo', 'resolución', 'amoled'],
      Battery: ['batería', 'bateria', 'autonomía', 'duración de batería', 'descarga'],
      Camera: ['cámara', 'camara', 'fotos', 'foto', 'video', 'vídeo', 'selfie'],
      Charging: ['carga', 'cargador', 'carga rápida'],
      Heating: ['calentamiento', 'calienta', 'sobrecalienta', 'temperatura'],
      Performance: ['rendimiento', 'velocidad', 'rapidez', 'fluidez', 'juegos', 'se traba', 'lento'],
      'Audio & Sound': ['sonido', 'audio', 'altavoz', 'altavoces', 'bocina', 'micrófono'],
      'Build & Design': ['diseño', 'construcción', 'materiales', 'acabado', 'peso', 'ligero'],
      'Software & UI': ['software', 'interfaz', 'actualización', 'sistema', 'aplicación', 'app', 'errores'],
      Connectivity: ['wifi', 'bluetooth', 'señal', 'red', '5g', 'conexión'],
      'Price & Value': ['precio', 'valor', 'costo', 'caro', 'barato', 'dinero'],
      'Delivery & Shipping': ['entrega', 'envío', 'envio', 'paquetería', 'llegó'],
      Packaging: ['empaque', 'embalaje', 'caja', 'paquete'],
      'Customer Service': ['servicio al cliente', 'atención al cliente', 'soporte', 'garantía', 'servicio', 'atención', 'el personal', 'camarero', 'mesero', 'recepción'],
      'Food & Taste': ['comida', 'sabor', 'porción', 'plato', 'restaurante'],
      Ambience: ['ambiente', 'atmósfera', 'música', 'decoración'],
      Cleanliness: ['limpieza', 'higiene', 'limpio', 'sucio'],
      'Room & Amenities': ['habitación', 'cuarto', 'cama', 'baño', 'ducha', 'piscina', 'toallas'],
      Location: ['ubicación', 'estacionamiento', 'cerca'],
      'Doctor & Care': ['doctor', 'médico', 'consulta', 'enfermera'],
      'Mileage & Engine': ['motor', 'kilometraje', 'consumo', 'frenos'],
      'Transactions & Fees': ['transacción', 'comisión', 'cargo', 'pago', 'reembolso'],
      'Course & Instructor': ['curso', 'profesor', 'instructor', 'clase', 'contenido'],
      Quality: ['calidad', 'durabilidad'],
      Usability: ['usabilidad', 'fácil de usar', 'manejo', 'ergonomía'],
      Reliability: ['fiabilidad', 'confiabilidad', 'estabilidad'],
    },
    positiveWords: {
      excelente: 0.9, increíble: 0.9, genial: 0.85, fantástico: 0.88, fantástica: 0.88,
      bueno: 0.72, buena: 0.72, buenos: 0.72, buenas: 0.72, bien: 0.6,
      nítida: 0.75, nítido: 0.75, brillante: 0.72, rápida: 0.75, rápido: 0.75,
      fluido: 0.75, fluida: 0.75, impecable: 0.88, perfecto: 0.9, perfecta: 0.9,
      recomiendo: 0.78, recomendado: 0.78, satisfecho: 0.8, satisfecha: 0.8,
      económico: 0.6, durable: 0.72, espectacular: 0.9, maravilloso: 0.88,
      maravillosa: 0.88, encantado: 0.85, encanta: 0.85, amable: 0.72, puntual: 0.72,
      potente: 0.72, limpio: 0.72, deliciosa: 0.85, delicioso: 0.85,
    },
    negativeWords: {
      malo: -0.78, mala: -0.78, malos: -0.78, malas: -0.78, pésimo: -0.92, pésima: -0.92,
      horrible: -0.92, terrible: -0.9, peor: -0.85, lento: -0.7, lenta: -0.7,
      caro: -0.68, cara: -0.68, sobrecalienta: -0.82, calienta: -0.72, defecto: -0.8,
      defectuoso: -0.85, roto: -0.85, rota: -0.85, dañado: -0.82, dañada: -0.82,
      retraso: -0.7, tarde: -0.68, decepcionante: -0.82, decepcionado: -0.82,
      decepción: -0.82, grosero: -0.85, sucio: -0.8, problema: -0.65, problemas: -0.7,
      pobre: -0.7, débil: -0.65, ruido: -0.58, inútil: -0.88, falla: -0.75, fallas: -0.75,
    },
    neutralWords: ['normal', 'regular', 'aceptable', 'promedio', 'estándar', 'básico', 'básica'],
    negations: ['no', 'nunca', 'jamás', 'ni', 'sin', 'tampoco'],
    intensifiers: { muy: 1.35, demasiado: 1.35, sumamente: 1.4, extremadamente: 1.45, súper: 1.35, super: 1.35, bastante: 1.2 },
    diminishers: { poco: 0.6, algo: 0.7, ligeramente: 0.6 },
    phrases: [
      { phrase: 'se descarga demasiado rápido', score: -0.86, polarity: 'negative' },
      { phrase: 'se descarga muy rápido', score: -0.84, polarity: 'negative' },
      { phrase: 'se descarga rápido', score: -0.78, polarity: 'negative' },
      { phrase: 'dura todo el día', score: 0.85, polarity: 'positive' },
      { phrase: 'no está mal', score: 0.45, polarity: 'positive' },
      { phrase: 'no esta mal', score: 0.45, polarity: 'positive' },
      { phrase: 'no vale la pena', score: -0.82, polarity: 'negative' },
      { phrase: 'vale la pena', score: 0.8, polarity: 'positive' },
      { phrase: 'se calienta mucho', score: -0.82, polarity: 'negative' },
      { phrase: 'no funciona', score: -0.88, polarity: 'negative' },
      { phrase: 'no es bueno', score: -0.72, polarity: 'negative' },
      { phrase: 'no es buena', score: -0.72, polarity: 'negative' },
      { phrase: 'carga rápida', score: 0.72, polarity: 'positive' },
      { phrase: 'muy buena calidad', score: 0.88, polarity: 'positive' },
      { phrase: 'mala calidad', score: -0.82, polarity: 'negative' },
    ],
    emotionCues: {
      Satisfaction: ['satisfecho', 'satisfecha', 'bueno', 'buena', 'vale la pena', 'puntual', 'funciona bien'],
      Happiness: ['encanta', 'encantado', 'feliz', 'alegre', 'maravilloso', 'delicioso'],
      Excitement: ['excelente', 'increíble', 'espectacular', 'fantástico', 'genial', 'impresionante'],
      Trust: ['recomiendo', 'confiable', 'original', 'auténtico', 'duradero'],
      Frustration: ['lento', 'problema', 'problemas', 'retraso', 'se calienta', 'se traba', 'se descarga'],
      Anger: ['pésimo', 'horrible', 'terrible', 'estafa', 'inútil', 'grosero', 'peor'],
      Disappointment: ['decepcionante', 'decepcionado', 'decepción', 'esperaba más', 'caro', 'no vale'],
      Indifference: ['regular', 'promedio', 'aceptable', 'normal'],
    },
  },

  // ========================= FRENCH (fr) =========================
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    script: 'Latin',
    rtl: false,
    noSpaceSegmentation: false,
    group: 'international',
    clauseMarkers: ['mais', 'cependant', 'pourtant', 'toutefois', 'bien que'],
    langMarkers: ['le', 'la', 'les', 'un', 'une', 'des', 'et', 'ce', 'très', 'vraiment', 'beaucoup', 'trop', 'vite', 'mais', 'est', 'pas', 'ne', 'avec', 'pour', 'par', 'batterie', 'décharge', 'caméra', 'écran', 'qualité', 'prix', 'téléphone', 'produit', 'son', 'performance', 'livraison', 'service', 'excellent', 'mauvais', 'mauvaise', 'bon', 'bonne', 'rapide', 'lent', 'moyen', 'surchauffe', 'fonctionne', 'retard', 'sont', 'je', 'il', 'elle', 'du', 'au', 'aux', 'sur', 'dans', 'mon', 'ma', 'mes', 'cette', 'bien', 'fluide', 'recommande', 'déçu', 'nul', 'parfait', 'génial', 'chambre', 'nourriture', 'été', 'était', 'ai', 'avons'],
    aspectKeywords: {
      Display: ['écran', 'ecran', 'affichage', 'luminosité', 'résolution', 'amoled'],
      Battery: ['batterie', 'autonomie', 'décharge'],
      Camera: ['caméra', 'camera', 'appareil photo', 'photo', 'photos', 'vidéo', 'selfie'],
      Charging: ['charge', 'chargeur', 'recharge', 'charge rapide'],
      Heating: ['chauffe', 'surchauffe', 'chaleur', 'température'],
      Performance: ['performance', 'performances', 'vitesse', 'rapidité', 'fluidité', 'jeux', 'lent'],
      'Audio & Sound': ['le son', 'du son', 'son est', 'audio', 'haut-parleur', 'enceinte', 'microphone'],
      'Build & Design': ['design', 'finition', 'fabrication', 'matériaux', 'poids', 'léger'],
      'Software & UI': ['logiciel', 'interface', 'mise à jour', 'système', 'application', 'bug'],
      Connectivity: ['wifi', 'bluetooth', 'réseau', 'signal', '5g', 'connexion'],
      'Price & Value': ['prix', 'valeur', 'coût', 'rapport qualité', 'cher', 'argent'],
      'Delivery & Shipping': ['livraison', 'expédition', 'colis', 'délai'],
      Packaging: ['emballage', 'boîte', 'boite', 'paquet'],
      'Customer Service': ['service client', 'support', 'assistance', 'garantie', 'service', 'personnel', 'serveur', 'réception'],
      'Food & Taste': ['nourriture', 'goût', 'repas', 'plat', 'restaurant'],
      Ambience: ['ambiance', 'atmosphère', 'musique', 'décor'],
      Cleanliness: ['propreté', 'hygiène', 'propre', 'chambre sale', 'est sale', 'très sale', 'était sale'],
      'Room & Amenities': ['chambre', 'le lit', 'salle de bain', 'douche', 'piscine', 'serviettes', 'climatisation'],
      Location: ['emplacement', 'localisation', 'parking'],
      'Doctor & Care': ['médecin', 'docteur', 'soin', 'consultation'],
      'Mileage & Engine': ['moteur', 'consommation', 'kilométrage', 'freins'],
      'Transactions & Fees': ['transaction', 'frais', 'paiement', 'remboursement'],
      'Course & Instructor': ['cours', 'formateur', 'professeur', 'contenu'],
      Quality: ['qualité', 'qualite', 'solidité', 'produit'],
      Usability: ['ergonomie', 'facile à utiliser', 'prise en main'],
      Reliability: ['fiabilité', 'stabilité'],
    },
    positiveWords: {
      excellent: 0.9, excellente: 0.9, génial: 0.85, fantastique: 0.88, incroyable: 0.9,
      bon: 0.72, bonne: 0.72, bien: 0.65, superbe: 0.88, parfait: 0.9, parfaite: 0.9,
      rapide: 0.75, fluide: 0.76, net: 0.7, lumineux: 0.74, lumineuse: 0.74,
      recommande: 0.78, satisfait: 0.8, satisfaite: 0.8, solide: 0.72, fiable: 0.76,
      magnifique: 0.88, agréable: 0.75, propre: 0.72, délicieux: 0.85,
    },
    negativeWords: {
      mauvais: -0.78, mauvaise: -0.78, horrible: -0.92, terrible: -0.9, nul: -0.88, nulle: -0.88,
      pire: -0.85, lent: -0.7, lente: -0.7, cher: -0.68, chère: -0.68,
      surchauffe: -0.84, chauffe: -0.72, défaut: -0.8, cassé: -0.85, cassée: -0.85,
      retard: -0.72, décevant: -0.82, déçu: -0.82, déçue: -0.82, déception: -0.82,
      impoli: -0.84, sale: -0.8, problème: -0.65, faible: -0.68, bruyant: -0.6, inutilisable: -0.88,
    },
    neutralWords: ['moyen', 'moyenne', 'correct', 'correcte', 'standard', 'ordinaire', 'basique', 'passable'],
    negations: ['ne', 'pas', 'jamais', 'aucun', 'aucune', 'rien', 'plus', 'sans', "n'est"],
    intensifiers: { très: 1.35, trop: 1.35, extrêmement: 1.45, vraiment: 1.3, super: 1.3, assez: 1.15 },
    diminishers: { peu: 0.6, légèrement: 0.6 },
    phrases: [
      { phrase: 'se décharge trop vite', score: -0.86, polarity: 'negative' },
      { phrase: 'se décharge vite', score: -0.78, polarity: 'negative' },
      { phrase: 'tient toute la journée', score: 0.86, polarity: 'positive' },
      { phrase: 'pas mal du tout', score: 0.62, polarity: 'positive' },
      { phrase: 'pas mal', score: 0.45, polarity: 'positive' },
      { phrase: 'ne vaut pas le prix', score: -0.82, polarity: 'negative' },
      { phrase: 'bon rapport qualité', score: 0.82, polarity: 'positive' },
      { phrase: 'ne fonctionne pas', score: -0.88, polarity: 'negative' },
      { phrase: 'ne marche pas', score: -0.88, polarity: 'negative' },
      { phrase: "n'est pas bon", score: -0.74, polarity: 'negative' },
      { phrase: "n'est pas bonne", score: -0.74, polarity: 'negative' },
      { phrase: 'pas bon', score: -0.7, polarity: 'negative' },
      { phrase: 'charge rapide', score: 0.72, polarity: 'positive' },
      { phrase: 'mauvaise qualité', score: -0.82, polarity: 'negative' },
    ],
    emotionCues: {
      Satisfaction: ['satisfait', 'satisfaite', 'bon', 'bonne', 'solide', 'rapport qualité'],
      Happiness: ['adore', 'heureux', 'magnifique', 'agréable', 'délicieux'],
      Excitement: ['excellent', 'génial', 'fantastique', 'incroyable', 'superbe', 'parfait'],
      Trust: ['recommande', 'fiable', 'authentique', 'durable'],
      Frustration: ['lent', 'problème', 'retard', 'chauffe', 'bug', 'décharge'],
      Anger: ['horrible', 'terrible', 'nul', 'arnaque', 'impoli', 'pire'],
      Disappointment: ['décevant', 'déçu', 'déçue', 'déception', 'trop cher'],
      Indifference: ['moyen', 'correct', 'standard', 'ordinaire'],
    },
  },

  // ========================= GERMAN (de) =========================
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    script: 'Latin',
    rtl: false,
    noSpaceSegmentation: false,
    group: 'international',
    clauseMarkers: ['aber', 'jedoch', 'allerdings', 'obwohl', 'doch'],
    langMarkers: ['der', 'die', 'das', 'ein', 'eine', 'sehr', 'aber', 'ist', 'war', 'nicht', 'und', 'mit', 'für', 'akku', 'kamera', 'bildschirm', 'display', 'qualität', 'preis', 'handy', 'ton', 'leistung', 'lieferung', 'service', 'gut', 'schlecht', 'schnell', 'langsam', 'durchschnittlich', 'überhitzt', 'entlädt', 'zu', 'produkt', 'empfehlen', 'empfehlenswert', 'toll', 'leider', 'hält', 'zimmer', 'essen', 'kam'],
    aspectKeywords: {
      Display: ['bildschirm', 'display', 'helligkeit', 'auflösung', 'amoled'],
      Battery: ['akku', 'batterie', 'akkulaufzeit', 'laufzeit'],
      Camera: ['kamera', 'foto', 'fotos', 'video', 'selfie'],
      Charging: ['laden', 'ladegerät', 'schnellladen', 'ladezeit'],
      Heating: ['überhitzt', 'überhitzung', 'wird warm', 'zu warm', 'heiß', 'temperatur', 'hitze'],
      Performance: ['leistung', 'geschwindigkeit', 'performance', 'flüssig', 'gaming', 'ruckelt', 'langsam'],
      'Audio & Sound': ['ton', 'sound', 'audio', 'lautsprecher', 'klang', 'mikrofon'],
      'Build & Design': ['design', 'verarbeitung', 'qualität', 'material', 'gewicht', 'leicht'],
      'Software & UI': ['software', 'oberfläche', 'update', 'system', 'app', 'fehler', 'bug'],
      Connectivity: ['wlan', 'wifi', 'bluetooth', 'netz', 'empfang', '5g', 'verbindung'],
      'Price & Value': ['preis', 'wert', 'preis-leistung', 'teuer', 'günstig', 'geld'],
      'Delivery & Shipping': ['lieferung', 'versand', 'paket', 'zustellung'],
      Packaging: ['verpackung', 'karton', 'schachtel'],
      'Customer Service': ['kundenservice', 'service', 'support', 'garantie', 'hilfe', 'das personal', 'kellner', 'rezeption', 'mitarbeiter'],
      'Food & Taste': ['essen', 'geschmack', 'portion', 'gericht', 'restaurant'],
      Ambience: ['ambiente', 'atmosphäre', 'musik', 'einrichtung'],
      Cleanliness: ['sauberkeit', 'hygiene', 'sauber', 'schmutzig'],
      'Room & Amenities': ['zimmer', 'bett', 'badezimmer', 'dusche', 'pool', 'klimaanlage', 'handtücher'],
      Location: ['lage', 'standort', 'parkplatz'],
      'Doctor & Care': ['arzt', 'behandlung', 'praxis', 'pflege'],
      'Mileage & Engine': ['motor', 'verbrauch', 'kilometer', 'bremsen'],
      'Transactions & Fees': ['transaktion', 'gebühr', 'zahlung', 'rückerstattung'],
      'Course & Instructor': ['kurs', 'dozent', 'lehrer', 'inhalt'],
      Quality: ['qualität', 'haltbarkeit'],
      Usability: ['bedienung', 'benutzerfreundlich', 'handhabung'],
      Reliability: ['zuverlässigkeit', 'stabilität'],
    },
    positiveWords: {
      freundlich: 0.75, hilfsbereit: 0.75, bequem: 0.7, ruhig: 0.55,
      ausgezeichnet: 0.9, fantastisch: 0.88, großartig: 0.88, hervorragend: 0.9,
      gut: 0.72, super: 0.82, toll: 0.8, perfekt: 0.9, schnell: 0.75, flüssig: 0.75,
      scharf: 0.74, hell: 0.72, klar: 0.72, empfehle: 0.78, zufrieden: 0.8,
      zuverlässig: 0.78, stabil: 0.74, günstig: 0.62, sauber: 0.72, lecker: 0.85,
      stark: 0.7, hochwertig: 0.82, beeindruckend: 0.84, wunderbar: 0.86,
    },
    negativeWords: {
      schlecht: -0.8, schrecklich: -0.92, furchtbar: -0.9, katastrophe: -0.92,
      langsam: -0.7, teuer: -0.68, überhitzt: -0.84, heiß: -0.68, defekt: -0.85,
      kaputt: -0.86, beschädigt: -0.82, verspätet: -0.72, enttäuschend: -0.82,
      enttäuscht: -0.82, enttäuschung: -0.82, unhöflich: -0.84, schmutzig: -0.8,
      problem: -0.65, probleme: -0.7, schwach: -0.68, laut: -0.58, nutzlos: -0.88,
      ruckelt: -0.78, müll: -0.9,
    },
    neutralWords: ['durchschnittlich', 'mittelmäßig', 'okay', 'ok', 'normal', 'standard', 'akzeptabel'],
    negations: ['nicht', 'kein', 'keine', 'keinen', 'nie', 'niemals', 'ohne'],
    intensifiers: { sehr: 1.35, zu: 1.25, extrem: 1.45, wirklich: 1.3, total: 1.3, ziemlich: 1.15 },
    diminishers: { etwas: 0.65, leicht: 0.6, wenig: 0.6 },
    phrases: [
      { phrase: 'entlädt sich zu schnell', score: -0.86, polarity: 'negative' },
      { phrase: 'entlädt sich schnell', score: -0.8, polarity: 'negative' },
      { phrase: 'hält den ganzen tag', score: 0.86, polarity: 'positive' },
      { phrase: 'nicht schlecht', score: 0.48, polarity: 'positive' },
      { phrase: 'nicht gut', score: -0.74, polarity: 'negative' },
      { phrase: 'hält nicht lange', score: -0.82, polarity: 'negative' },
      { phrase: 'nicht lange', score: -0.7, polarity: 'negative' },
      { phrase: 'funktioniert nicht', score: -0.88, polarity: 'negative' },
      { phrase: 'das geld nicht wert', score: -0.84, polarity: 'negative' },
      { phrase: 'wird sehr heiß', score: -0.8, polarity: 'negative' },
      { phrase: 'sehr gute qualität', score: 0.88, polarity: 'positive' },
      { phrase: 'schlechte qualität', score: -0.82, polarity: 'negative' },
      { phrase: 'schnelle lieferung', score: 0.78, polarity: 'positive' },
    ],
    emotionCues: {
      Satisfaction: ['zufrieden', 'gut', 'zuverlässig', 'preis-leistung', 'hochwertig'],
      Happiness: ['toll', 'liebe', 'wunderbar', 'lecker', 'begeistert'],
      Excitement: ['ausgezeichnet', 'fantastisch', 'großartig', 'hervorragend', 'perfekt', 'super'],
      Trust: ['empfehle', 'zuverlässig', 'stabil', 'original'],
      Frustration: ['langsam', 'problem', 'verspätet', 'überhitzt', 'ruckelt', 'entlädt'],
      Anger: ['schrecklich', 'furchtbar', 'katastrophe', 'unhöflich', 'betrug', 'müll'],
      Disappointment: ['enttäuschend', 'enttäuscht', 'enttäuschung', 'zu teuer', 'nicht wert'],
      Indifference: ['durchschnittlich', 'mittelmäßig', 'okay', 'normal'],
    },
  },

  // ========================= PORTUGUESE (pt) =========================
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    script: 'Latin',
    rtl: false,
    noSpaceSegmentation: false,
    group: 'international',
    clauseMarkers: ['mas', 'porém', 'porem', 'contudo', 'embora', 'entretanto'],
    langMarkers: ['o', 'a', 'os', 'as', 'um', 'uma', 'e', 'é', 'em', 'muito', 'demais', 'mas', 'porém', 'está', 'não', 'nao', 'com', 'para', 'bateria', 'câmera', 'camera', 'tela', 'qualidade', 'preço', 'celular', 'som', 'desempenho', 'entrega', 'atendimento', 'frete', 'excelente', 'ruim', 'bom', 'boa', 'rápido', 'lento', 'regular', 'normal', 'esquenta', 'trava', 'descarrega', 'ótimo', 'ótima', 'péssimo', 'produto', 'recomendo', 'custo', 'benefício', 'chegou', 'veio', 'gostei', 'adorei', 'meu', 'minha', 'quarto', 'comida', 'foi', 'são'],
    aspectKeywords: {
      Display: ['tela', 'display', 'brilho', 'resolução', 'amoled'],
      Battery: ['bateria', 'autonomia', 'descarga', 'descarrega'],
      Camera: ['câmera', 'camera', 'foto', 'fotos', 'vídeo', 'selfie'],
      Charging: ['carga', 'carregador', 'carregamento', 'carrega rápido'],
      Heating: ['aquecimento', 'esquenta', 'superaquecimento', 'quente'],
      Performance: ['desempenho', 'velocidade', 'fluidez', 'jogos', 'trava', 'lento'],
      'Audio & Sound': ['som', 'áudio', 'audio', 'alto-falante', 'microfone'],
      'Build & Design': ['design', 'construção', 'acabamento', 'material', 'peso', 'leve'],
      'Software & UI': ['software', 'interface', 'atualização', 'sistema', 'aplicativo', 'app', 'erro'],
      Connectivity: ['wifi', 'bluetooth', 'sinal', 'rede', '5g', 'conexão'],
      'Price & Value': ['preço', 'valor', 'custo-benefício', 'caro', 'barato', 'dinheiro'],
      'Delivery & Shipping': ['entrega', 'frete', 'envio', 'chegou'],
      Packaging: ['embalagem', 'caixa', 'pacote'],
      'Customer Service': ['atendimento', 'suporte', 'serviço', 'garantia', 'funcionários', 'garçom', 'recepção'],
      'Food & Taste': ['comida', 'sabor', 'porção', 'prato', 'restaurante'],
      Ambience: ['ambiente', 'atmosfera', 'música'],
      Cleanliness: ['limpeza', 'higiene', 'limpo', 'sujo'],
      'Room & Amenities': ['quarto', 'cama', 'banheiro', 'chuveiro', 'piscina', 'toalhas', 'ar condicionado'],
      Location: ['localização', 'estacionamento'],
      'Doctor & Care': ['médico', 'doutor', 'consulta', 'enfermeira'],
      'Mileage & Engine': ['motor', 'consumo', 'quilometragem', 'freios'],
      'Transactions & Fees': ['transação', 'taxa', 'pagamento', 'reembolso'],
      'Course & Instructor': ['curso', 'professor', 'instrutor', 'conteúdo'],
      Quality: ['qualidade', 'durabilidade'],
      Usability: ['usabilidade', 'fácil de usar'],
      Reliability: ['confiabilidade', 'estabilidade'],
    },
    positiveWords: {
      excelente: 0.9, incrível: 0.9, ótimo: 0.85, ótima: 0.85, otima: 0.85, otimo: 0.85,
      bom: 0.72, boa: 0.72, maravilhoso: 0.88, maravilhosa: 0.88, perfeito: 0.9, perfeita: 0.9,
      rápido: 0.75, rápida: 0.75, fluido: 0.76, nítida: 0.75, nítido: 0.75,
      brilhante: 0.72, recomendo: 0.78, satisfeito: 0.8, satisfeita: 0.8, durável: 0.74,
      fantástico: 0.88, lindo: 0.8, linda: 0.8, limpo: 0.72, deliciosa: 0.85,
    },
    negativeWords: {
      ruim: -0.78, péssimo: -0.92, péssima: -0.92, horrível: -0.92, terrível: -0.9,
      pior: -0.85, lento: -0.7, lenta: -0.7, caro: -0.68, cara: -0.68,
      esquenta: -0.75, superaquece: -0.84, defeito: -0.82, quebrado: -0.86,
      danificado: -0.82, atraso: -0.72, atrasada: -0.72, decepcionante: -0.82,
      decepcionado: -0.82, decepção: -0.82, grosseiro: -0.84, sujo: -0.8,
      problema: -0.65, problemas: -0.7, fraco: -0.68, fraca: -0.68, trava: -0.78,
    },
    neutralWords: ['normal', 'regular', 'razoável', 'médio', 'aceitável', 'padrão', 'básico'],
    negations: ['não', 'nao', 'nunca', 'jamais', 'nem', 'sem'],
    intensifiers: { muito: 1.35, demais: 1.35, extremamente: 1.45, super: 1.32, bastante: 1.2 },
    diminishers: { pouco: 0.6, levemente: 0.6 },
    phrases: [
      { phrase: 'descarrega rápido demais', score: -0.86, polarity: 'negative' },
      { phrase: 'descarrega muito rápido', score: -0.84, polarity: 'negative' },
      { phrase: 'descarrega rápido', score: -0.78, polarity: 'negative' },
      { phrase: 'dura o dia inteiro', score: 0.86, polarity: 'positive' },
      { phrase: 'não é ruim', score: 0.45, polarity: 'positive' },
      { phrase: 'não vale a pena', score: -0.82, polarity: 'negative' },
      { phrase: 'vale a pena', score: 0.8, polarity: 'positive' },
      { phrase: 'não funciona', score: -0.88, polarity: 'negative' },
      { phrase: 'não é bom', score: -0.72, polarity: 'negative' },
      { phrase: 'não é boa', score: -0.72, polarity: 'negative' },
      { phrase: 'esquenta muito', score: -0.82, polarity: 'negative' },
      { phrase: 'carregamento rápido', score: 0.72, polarity: 'positive' },
      { phrase: 'ótima qualidade', score: 0.86, polarity: 'positive' },
      { phrase: 'qualidade ruim', score: -0.82, polarity: 'negative' },
    ],
    emotionCues: {
      Satisfaction: ['satisfeito', 'satisfeita', 'bom', 'boa', 'vale a pena', 'custo-benefício'],
      Happiness: ['amei', 'adoro', 'maravilhoso', 'feliz', 'deliciosa'],
      Excitement: ['excelente', 'incrível', 'ótimo', 'ótima', 'fantástico', 'perfeito'],
      Trust: ['recomendo', 'confiável', 'original', 'durável'],
      Frustration: ['lento', 'problema', 'atraso', 'esquenta', 'trava', 'descarrega'],
      Anger: ['péssimo', 'horrível', 'terrível', 'golpe', 'grosseiro', 'pior'],
      Disappointment: ['decepcionante', 'decepcionado', 'decepção', 'caro', 'não vale'],
      Indifference: ['regular', 'razoável', 'médio', 'normal'],
    },
  },

  // ========================= ARABIC (ar) =========================
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    script: 'Arabic',
    rtl: true,
    noSpaceSegmentation: false,
    group: 'international',
    clauseMarkers: ['لكن', 'ولكن', 'إلا أن', 'رغم', 'بالرغم'],
    langMarkers: ['البطارية', 'الكاميرا', 'الشاشة', 'الهاتف', 'ممتازة', 'ممتاز', 'رائع', 'رائعة', 'جيد', 'جيدة', 'سيئ', 'سيئة', 'جدا', 'جداً', 'لكن', 'ولكن', 'ليس', 'ليست', 'غير', 'التوصيل', 'السعر', 'الخدمة', 'الجودة', 'تفرغ', 'بسرعة', 'يسخن', 'الأداء'],
    aspectKeywords: {
      Display: ['الشاشة', 'شاشة', 'سطوع', 'الدقة'],
      Battery: ['البطارية', 'بطارية', 'الشحن', 'الاستخدام'],
      Camera: ['الكاميرا', 'كاميرا', 'التصوير', 'الصور', 'فيديو'],
      Charging: ['الشحن', 'الشاحن', 'شحن سريع', 'يشحن'],
      Heating: ['يسخن', 'سخونة', 'حرارة', 'الحرارة'],
      Performance: ['الأداء', 'أداء', 'السرعة', 'سرعة', 'بطيء', 'تعليق', 'ألعاب'],
      'Audio & Sound': ['الصوت', 'صوت', 'السماعة', 'سماعات', 'ميكروفون'],
      'Build & Design': ['التصميم', 'تصميم', 'الخامة', 'البناء', 'الوزن', 'وزن'],
      'Software & UI': ['النظام', 'الواجهة', 'التحديث', 'التطبيق', 'برامج'],
      Connectivity: ['الواي فاي', 'بلوتوث', 'الشبكة', 'الإشارة', 'اتصال'],
      'Price & Value': ['السعر', 'سعر', 'القيمة', 'غالي', 'رخيص', 'المال'],
      'Delivery & Shipping': ['التوصيل', 'توصيل', 'الشحن', 'الطلب'],
      Packaging: ['التغليف', 'العلبة', 'الصندوق'],
      'Customer Service': ['خدمة العملاء', 'الخدمة', 'الدعم', 'الضمان', 'الموظفون', 'الموظفين', 'النادل', 'الاستقبال'],
      'Food & Taste': ['الطعام', 'الأكل', 'الطعم', 'الوجبة', 'المطعم'],
      Ambience: ['الأجواء', 'المكان', 'الموسيقى'],
      Cleanliness: ['النظافة', 'نظيف', 'متسخ'],
      'Room & Amenities': ['الغرفة', 'غرفة', 'السرير', 'الحمام', 'المسبح', 'التكييف'],
      Location: ['الموقع', 'المواقف'],
      'Doctor & Care': ['الطبيب', 'الدكتور', 'العلاج', 'الموعد'],
      'Mileage & Engine': ['المحرك', 'الوقود', 'الفرامل'],
      'Transactions & Fees': ['المعاملة', 'الرسوم', 'الدفع', 'الاسترجاع'],
      'Course & Instructor': ['الدورة', 'المدرب', 'الأستاذ', 'المحتوى'],
      Quality: ['الجودة', 'جودة', 'المتانة'],
      Usability: ['سهولة الاستخدام', 'الاستخدام'],
      Reliability: ['الموثوقية', 'الاستقرار'],
    },
    positiveWords: {
      ممتاز: 0.9, ممتازة: 0.9, رائع: 0.88, رائعة: 0.88, جيد: 0.72, جيدة: 0.72,
      سريع: 0.75, سريعة: 0.75, جميلة: 0.78, جميل: 0.78, واضحة: 0.74, واضح: 0.74,
      مذهل: 0.9, مذهلة: 0.9, راضي: 0.8, راضية: 0.8, أنصح: 0.78, قوي: 0.74,
      قوية: 0.74, نظيف: 0.72, نظيفة: 0.72, لذيذ: 0.84, سلس: 0.76, سلسة: 0.76,
      أصلي: 0.76, مريح: 0.74,
    },
    negativeWords: {
      سيئ: -0.82, سيئة: -0.82, سيء: -0.82, فظيع: -0.92, فظيعة: -0.92, بطيء: -0.72,
      بطيئة: -0.72, غالي: -0.68, غالية: -0.68, ضعيف: -0.72, ضعيفة: -0.72,
      يسخن: -0.75, سخونة: -0.74, متأخر: -0.72, مكسور: -0.86, عيب: -0.78,
      مشكلة: -0.68, مخيب: -0.82, وقح: -0.84, متسخ: -0.8, رديء: -0.85,
      رديئة: -0.85, لايعمل: -0.88, فاشل: -0.88,
    },
    neutralWords: ['عادي', 'عادية', 'متوسط', 'متوسطة', 'مقبول', 'مقبولة'],
    negations: ['لا', 'ليس', 'ليست', 'غير', 'لم', 'لن', 'بدون'],
    intensifiers: { جداً: 1.35, جدا: 1.35, للغاية: 1.4, كثيراً: 1.3, كثيرا: 1.3, تماماً: 1.25 },
    diminishers: { قليلاً: 0.6, قليلا: 0.6, نوعاً: 0.65 },
    phrases: [
      { phrase: 'تفرغ بسرعة', score: -0.84, polarity: 'negative' },
      { phrase: 'تنفد بسرعة', score: -0.84, polarity: 'negative' },
      { phrase: 'تدوم طوال اليوم', score: 0.86, polarity: 'positive' },
      { phrase: 'ليست سيئة', score: 0.48, polarity: 'positive' },
      { phrase: 'ليس سيئا', score: 0.48, polarity: 'positive' },
      { phrase: 'ليس سيئاً', score: 0.48, polarity: 'positive' },
      { phrase: 'لا يستحق السعر', score: -0.84, polarity: 'negative' },
      { phrase: 'يستحق السعر', score: 0.82, polarity: 'positive' },
      { phrase: 'يسخن بسرعة', score: -0.82, polarity: 'negative' },
      { phrase: 'لا يعمل', score: -0.88, polarity: 'negative' },
      { phrase: 'غير جيد', score: -0.74, polarity: 'negative' },
      { phrase: 'غير جيدة', score: -0.74, polarity: 'negative' },
      { phrase: 'شحن سريع', score: 0.72, polarity: 'positive' },
      { phrase: 'توصيل سريع', score: 0.76, polarity: 'positive' },
    ],
    emotionCues: {
      Satisfaction: ['راضي', 'راضية', 'جيد', 'جيدة', 'ممتاز', 'يستحق'],
      Happiness: ['رائع', 'رائعة', 'جميل', 'جميلة', 'لذيذ', 'سعيد'],
      Excitement: ['ممتازة', 'مذهل', 'مذهلة', 'رائع'],
      Trust: ['أنصح', 'أصلي', 'موثوق', 'ضمان'],
      Frustration: ['تفرغ', 'يسخن', 'بطيء', 'متأخر', 'مشكلة', 'تعليق'],
      Anger: ['سيئ', 'سيئة', 'فظيع', 'رديء', 'وقح', 'احتيال'],
      Disappointment: ['مخيب', 'غالي', 'لا يستحق', 'ضعيف'],
      Indifference: ['عادي', 'متوسط', 'مقبول'],
    },
  },

  // ========================= CHINESE (zh) =========================
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    script: 'Han',
    rtl: false,
    noSpaceSegmentation: true,
    group: 'international',
    clauseMarkers: ['但是', '但', '不过', '可是', '然而', '虽然'],
    langMarkers: ['的', '很', '非常', '但是', '不过', '电池', '屏幕', '相机', '手机', '质量', '价格', '发货', '客服', '太快', '发热', '不错', '很好', '很差', '值得'],
    aspectKeywords: {
      Display: ['屏幕', '显示', '亮度', '分辨率'],
      Battery: ['电池', '续航', '电量', '掉电'],
      Camera: ['相机', '拍照', '镜头', '照片', '摄像', '自拍'],
      Charging: ['充电', '快充', '充电器'],
      Heating: ['发热', '发烫', '散热', '温度'],
      Performance: ['性能', '速度', '流畅', '卡顿', '游戏'],
      'Audio & Sound': ['音效', '音质', '声音', '扬声器', '喇叭', '麦克风'],
      'Build & Design': ['外观', '设计', '手感', '做工', '材质', '重量'],
      'Software & UI': ['系统', '界面', '软件', '更新', '应用', 'bug'],
      Connectivity: ['wifi', '蓝牙', '信号', '网络', '5g'],
      'Price & Value': ['价格', '性价比', '价钱', '贵', '便宜', '值'],
      'Delivery & Shipping': ['物流', '发货', '配送', '快递', '送货'],
      Packaging: ['包装', '盒子', '外箱'],
      'Customer Service': ['客服', '售后', '服务', '保修', '服务员', '员工', '前台'],
      'Food & Taste': ['味道', '食物', '口感', '分量', '餐厅'],
      Ambience: ['环境', '氛围', '装修'],
      Cleanliness: ['卫生', '干净', '清洁', '脏'],
      'Room & Amenities': ['房间', '床', '浴室', '卫生间', '空调', '泳池'],
      Location: ['位置', '交通', '停车'],
      'Doctor & Care': ['医生', '态度', '护士', '看诊'],
      'Mileage & Engine': ['发动机', '油耗', '刹车', '动力'],
      'Transactions & Fees': ['交易', '手续费', '退款', '支付'],
      'Course & Instructor': ['课程', '老师', '内容', '讲师'],
      Quality: ['质量', '品质', '做工'],
      Usability: ['易用', '操作', '方便'],
      Reliability: ['稳定', '可靠', '耐用'],
    },
    positiveWords: {
      很好: 0.82, 好: 0.7, 棒: 0.82, 极好: 0.9, 优秀: 0.85, 清晰: 0.75, 漂亮: 0.78,
      流畅: 0.78, 快: 0.7, 满意: 0.8, 推荐: 0.78, 耐用: 0.76, 惊艳: 0.9,
      完美: 0.9, 靠谱: 0.76, 实惠: 0.72, 干净: 0.72, 好吃: 0.84, 及时: 0.72,
      不错: 0.65, 超值: 0.85, 给力: 0.82, 细腻: 0.74, 舒服: 0.72,
    },
    negativeWords: {
      差: -0.78, 很差: -0.88, 糟糕: -0.9, 烂: -0.9, 慢: -0.7, 贵: -0.68,
      发烫: -0.82, 发热: -0.7, 卡顿: -0.8, 掉电: -0.75, 失望: -0.82, 坏: -0.82,
      损坏: -0.84, 延迟: -0.7, 脏: -0.8, 噪音: -0.6, 问题: -0.65, 垃圾: -0.92,
      难用: -0.8, 漏电: -0.82, 闪退: -0.82, 敷衍: -0.78,
    },
    neutralWords: ['一般', '普通', '还好', '中规中矩', '马马虎虎', '凑合'],
    negations: ['不', '没', '没有', '不是', '不会', '并不', '毫不'],
    intensifiers: { 非常: 1.4, 很: 1.25, 太: 1.35, 特别: 1.35, 极其: 1.45, 超级: 1.35 },
    diminishers: { 有点: 0.65, 稍微: 0.6, 略: 0.6 },
    phrases: [
      { phrase: '掉电太快', score: -0.86, polarity: 'negative' },
      { phrase: '掉电很快', score: -0.82, polarity: 'negative' },
      { phrase: '耗电太快', score: -0.86, polarity: 'negative' },
      { phrase: '用一整天', score: 0.86, polarity: 'positive' },
      { phrase: '还不赖', score: 0.52, polarity: 'positive' },
      { phrase: '还不错', score: 0.62, polarity: 'positive' },
      { phrase: '并不差', score: 0.48, polarity: 'positive' },
      { phrase: '不差', score: 0.45, polarity: 'positive' },
      { phrase: '不值得', score: -0.82, polarity: 'negative' },
      { phrase: '不值', score: -0.8, polarity: 'negative' },
      { phrase: '值得买', score: 0.84, polarity: 'positive' },
      { phrase: '发热严重', score: -0.86, polarity: 'negative' },
      { phrase: '不太好', score: -0.66, polarity: 'negative' },
      { phrase: '不好', score: -0.74, polarity: 'negative' },
      { phrase: '无法使用', score: -0.9, polarity: 'negative' },
      { phrase: '充电很快', score: 0.78, polarity: 'positive' },
      { phrase: '发货很快', score: 0.78, polarity: 'positive' },
      { phrase: '性价比高', score: 0.84, polarity: 'positive' },
    ],
    emotionCues: {
      Satisfaction: ['满意', '不错', '清晰', '流畅', '性价比高', '值得'],
      Happiness: ['喜欢', '漂亮', '好吃', '开心', '舒服'],
      Excitement: ['惊艳', '完美', '超值', '太棒', '优秀', '给力'],
      Trust: ['推荐', '靠谱', '耐用', '正品'],
      Frustration: ['卡顿', '掉电', '发热', '发烫', '慢', '延迟', '问题'],
      Anger: ['垃圾', '糟糕', '烂', '骗子', '差劲'],
      Disappointment: ['失望', '不值得', '贵', '一般般', '不太好'],
      Indifference: ['一般', '普通', '还好', '中规中矩'],
    },
  },

  // ========================= JAPANESE (ja) =========================
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    script: 'Japanese',
    rtl: false,
    noSpaceSegmentation: true,
    group: 'international',
    clauseMarkers: ['けど', 'けれど', 'しかし', 'ただ', 'でも', 'ものの', 'ですが', 'ますが'],
    langMarkers: ['の', 'は', 'が', 'を', 'に', 'て', 'です', 'ます', 'けど', 'しかし', 'とても', 'バッテリー', 'カメラ', '画面', '性能', '価格', '配送', '対応', '良い', '悪い'],
    aspectKeywords: {
      Display: ['画面', 'ディスプレイ', '画質', '明るさ', '液晶'],
      Battery: ['バッテリー', '電池', '充電持ち', '持ち'],
      Camera: ['カメラ', '写真', '撮影', '動画', '画角'],
      Charging: ['充電', '急速充電', '充電器'],
      Heating: ['発熱', '熱く', '熱い', '温度', '放熱'],
      Performance: ['性能', '動作', '速度', 'サクサク', 'ゲーム', '重い', '遅い'],
      'Audio & Sound': ['音質', '音', 'スピーカー', 'マイク'],
      'Build & Design': ['デザイン', '見た目', '質感', '重さ', '軽い'],
      'Software & UI': ['ソフト', 'アプリ', 'アップデート', 'システム', 'バグ', '操作性'],
      Connectivity: ['wifi', 'ブルートゥース', '電波', '接続', '通信'],
      'Price & Value': ['価格', '値段', 'コスパ', '高い', '安い'],
      'Delivery & Shipping': ['配送', '発送', '到着', '梱包'],
      Packaging: ['梱包', '箱', 'パッケージ'],
      'Customer Service': ['カスタマー', 'サポート', '対応', '保証', 'サービス', 'スタッフ', '店員', 'フロント'],
      'Food & Taste': ['味', '料理', '量', '食事', '店'],
      Ambience: ['雰囲気', '内装', '音楽'],
      Cleanliness: ['清潔', 'きれい', '汚れ', '汚い'],
      'Room & Amenities': ['部屋', 'ベッド', '浴室', 'バスルーム', 'エアコン', 'プール'],
      Location: ['立地', '場所', 'アクセス', '駐車場'],
      'Doctor & Care': ['先生', '医師', '診察', '看護師'],
      'Mileage & Engine': ['エンジン', '燃費', 'ブレーキ'],
      'Transactions & Fees': ['取引', '手数料', '返金', '支払い'],
      'Course & Instructor': ['講座', '講師', '内容', '授業'],
      Quality: ['品質', 'クオリティ', '作り'],
      Usability: ['使いやすさ', '使いやすい', '操作'],
      Reliability: ['信頼性', '安定性', '耐久性'],
    },
    positiveWords: {
      素晴らしい: 0.9, 最高: 0.92, 良い: 0.74, いい: 0.7, きれい: 0.78, 綺麗: 0.78,
      鮮やか: 0.78, 速い: 0.74, 早い: 0.72, サクサク: 0.8, 快適: 0.78,
      満足: 0.82, おすすめ: 0.78, 優秀: 0.84, 完璧: 0.9, 丈夫: 0.74,
      丁寧: 0.76, おいしい: 0.85, 美味しい: 0.85, 使いやすい: 0.78, 安定: 0.72,
    },
    negativeWords: {
      悪い: -0.8, ひどい: -0.9, 最悪: -0.95, 遅い: -0.72, 重い: -0.68, 高い: -0.65,
      発熱: -0.74, 熱い: -0.72, 不満: -0.8, 残念: -0.8, 壊れ: -0.84, 故障: -0.86,
      不具合: -0.8, 汚い: -0.82, 雑: -0.72, 遅延: -0.72, 問題: -0.65, ゴミ: -0.92,
      減り: -0.58,
    },
    neutralWords: ['普通', 'まあまあ', '平均的', '可もなく不可もなく', '標準'],
    negations: ['ない', 'ません', 'じゃない', 'ではない', 'ず'],
    postNegations: ['ない', 'ません', 'じゃない', 'ではない', 'ず', 'よくない', '悪くない'],
    intensifiers: { とても: 1.35, すごく: 1.35, かなり: 1.25, 非常に: 1.4, めちゃくちゃ: 1.4 },
    diminishers: { 少し: 0.6, やや: 0.65, ちょっと: 0.65 },
    phrases: [
      { phrase: '減りが早すぎる', score: -0.86, polarity: 'negative' },
      { phrase: '減りが早い', score: -0.8, polarity: 'negative' },
      { phrase: '一日中持つ', score: 0.86, polarity: 'positive' },
      { phrase: '悪くない', score: 0.48, polarity: 'positive' },
      { phrase: '悪くはない', score: 0.48, polarity: 'positive' },
      { phrase: 'よくない', score: -0.74, polarity: 'negative' },
      { phrase: '良くない', score: -0.74, polarity: 'negative' },
      { phrase: '価値がない', score: -0.84, polarity: 'negative' },
      { phrase: 'コスパ最高', score: 0.88, polarity: 'positive' },
      { phrase: 'コスパが良い', score: 0.84, polarity: 'positive' },
      { phrase: '使えない', score: -0.88, polarity: 'negative' },
      { phrase: '動かない', score: -0.88, polarity: 'negative' },
      { phrase: '発熱がひどい', score: -0.86, polarity: 'negative' },
      { phrase: '熱くなる', score: -0.76, polarity: 'negative' },
      { phrase: '配送が早い', score: 0.78, polarity: 'positive' },
      { phrase: '対応が丁寧', score: 0.8, polarity: 'positive' },
    ],
    emotionCues: {
      Satisfaction: ['満足', '快適', '使いやすい', 'コスパ', '丁寧', '良い'],
      Happiness: ['好き', '嬉しい', '美味しい', 'おいしい', 'きれい'],
      Excitement: ['最高', '素晴らしい', '完璧', '感動', '優秀'],
      Trust: ['おすすめ', '信頼', '安定', '丈夫'],
      Frustration: ['遅い', '重い', '発熱', '不具合', '遅延', '減りが早い'],
      Anger: ['最悪', 'ひどい', 'ゴミ', '詐欺', '壊れ'],
      Disappointment: ['残念', '不満', '高い', '期待外れ', '価値がない'],
      Indifference: ['普通', 'まあまあ', '平均的'],
    },
  },
];

const PACK_BY_CODE = new Map<string, LanguagePackConfig>(
  INTERNATIONAL_LANGUAGE_PACKS.map((p) => [p.code, p])
);

export function getLanguagePack(code: string): LanguagePackConfig | undefined {
  return PACK_BY_CODE.get(code);
}

export function listSupportedLanguages(): PublicLanguageMeta[] {
  return [
    ...CORE_AND_INDIC_LANGUAGES,
    ...INTERNATIONAL_LANGUAGE_PACKS.map((p) => ({
      code: p.code,
      name: p.name,
      nativeName: p.nativeName,
      script: p.script,
      rtl: p.rtl,
      group: p.group,
    })),
  ];
}

export function isRtlLanguageCode(code?: string | null): boolean {
  if (!code) return false;
  const c = code.toLowerCase().split('-')[0];
  return c === 'ar' || c === 'ur' || c === 'he' || c === 'fa';
}

export function isRtlText(text?: string | null): boolean {
  if (!text) return false;
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

/**
 * Script + statistical disambiguation for the 7 international languages.
 * Returns null if no strong international signal is found (lets existing Indic/EN detector run).
 */
export function detectInternationalLanguage(text: string): {
  code: string;
  name: string;
  confidence: number;
  isCodeMixed: boolean;
  scriptDetected: string;
} | null {
  const letters = text.match(/[\p{L}]/gu) ?? [];
  const totalLetters = Math.max(1, letters.length);
  const latinCount = (text.match(/[A-Za-z]/g) ?? []).length;

  // 1. Japanese: Hiragana / Katakana present (distinguishes ja from zh!)
  const jpKana = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) ?? []).length;
  const cjkHan = (text.match(/[\u4E00-\u9FFF]/g) ?? []).length;
  if (jpKana >= 2 || (jpKana >= 1 && cjkHan >= 1)) {
    const isCodeMixed = latinCount >= 4 && latinCount / totalLetters >= 0.2;
    return {
      code: isCodeMixed ? 'ja-en' : 'ja',
      name: isCodeMixed ? 'Japanese-English (Mixed)' : 'Japanese',
      confidence: Number(Math.min(0.99, 0.78 + ((jpKana + cjkHan) / totalLetters) * 0.2).toFixed(3)),
      isCodeMixed,
      scriptDetected: 'Japanese',
    };
  }

  // 2. Chinese: Han characters without Japanese kana
  if (cjkHan >= 2) {
    const isCodeMixed = latinCount >= 4 && latinCount / totalLetters >= 0.2;
    return {
      code: isCodeMixed ? 'zh-en' : 'zh',
      name: isCodeMixed ? 'Chinese-English (Mixed)' : 'Chinese',
      confidence: Number(Math.min(0.99, 0.76 + (cjkHan / totalLetters) * 0.22).toFixed(3)),
      isCodeMixed,
      scriptDetected: 'Han',
    };
  }

  // 3. Arabic vs Urdu disambiguation (both share U+0600-U+06FF)
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) ?? []).length;
  if (arabicChars >= 2) {
    const urduOnlyChars = (text.match(/[ٹڈڑںےھچپژگ]/g) ?? []).length;
    const urduWords = ['بہترین', 'اچھا', 'خراب', 'پریشان', 'مایوس', 'نہیں', 'ہے', 'اور', 'بہت', 'شکریہ'];
    const urduWordHits = urduWords.filter((w) => text.includes(w)).length;
    if (urduOnlyChars === 0 && urduWordHits === 0) {
      const isCodeMixed = latinCount >= 4 && latinCount / totalLetters >= 0.2;
      return {
        code: isCodeMixed ? 'ar-en' : 'ar',
        name: isCodeMixed ? 'Arabic-English (Mixed)' : 'Arabic',
        confidence: Number(Math.min(0.98, 0.74 + (arabicChars / totalLetters) * 0.24).toFixed(3)),
        isCodeMixed,
        scriptDetected: 'Arabic',
      };
    }
    return null; // Let Urdu handler in nlpEngine classify it as ur
  }

  // 4. Latin-script statistical disambiguation (es, fr, de, pt)
  const lower = text.toLowerCase();
  const tokens = lower.match(/[\p{L}\p{M}']+/gu) ?? [];
  if (tokens.length === 0) return null;

  const latinPacks = INTERNATIONAL_LANGUAGE_PACKS.filter((p) => p.script === 'Latin');
  const enStop = new Set(['the', 'is', 'are', 'was', 'were', 'and', 'but', 'with', 'for', 'this', 'that', 'not', 'very', 'good', 'bad', 'great', 'phone', 'battery', 'camera', 'display', 'screen', 'price',
    'it', 'its', "it's", 'i', 'my', 'of', 'to', 'in', 'on', 'nice', 'awesome', 'worst', 'best', 'product', 'quality', 'delivery', 'fast', 'slow', 'love', 'poor', 'waste', 'value', 'money', 'too', 'so', 'really', 'works', 'working']);
  const enHits = tokens.filter((t) => enStop.has(t)).length;
  // Words spelled the same in English and these languages count only a little, so short English
  // reviews such as "Excellent service." are not mistaken for French/Spanish.
  const sharedLatinWords = new Set(['a', 'o', 'e', 'as', 'son', 'excellent', 'service', 'performance', 'camera', 'super', 'normal', 'regular', 'total', 'final', 'original', 'design', 'display', 'app', 'update', 'gaming', 'video', 'sound', 'top', 'ok']);

  let best: { pack: LanguagePackConfig; score: number } | null = null;
  for (const pack of latinPacks) {
    const markerSet = new Set(pack.langMarkers);
    let score = 0;
    for (const tok of tokens) {
      // Also accept simple plurals (rapides -> rapide, buenos -> bueno)
      const singular = tok.length > 4 && tok.endsWith('s') ? tok.slice(0, -1) : tok;
      if (markerSet.has(tok) || (pack.code !== 'de' && markerSet.has(singular))) {
        score += sharedLatinWords.has(tok) ? 0.3 : 1;
      }
      // Distinct diacritic bonuses (language-unique chars weighted higher than shared accents)
      if (pack.code === 'es') {
        if (/[ñ¿¡]/.test(tok)) score += 1.2;
        else if (/[áíóúé]/.test(tok)) score += 0.4;
      }
      if (pack.code === 'fr') {
        if (/[èêëàâùûîïœç]/.test(tok)) score += 1.0;
        else if (/[é]/.test(tok)) score += 0.5;
      }
      if (pack.code === 'de' && /[äöüß]/.test(tok)) score += 1.2;
      if (pack.code === 'pt') {
        if (/[ãõâêôç]/.test(tok)) score += 1.2;
        else if (/[áéíóú]/.test(tok)) score += 0.4;
      }
    }
    if (!best || score > best.score) best = { pack, score };
  }

  // Require clear signal over English stopwords. Short reviews (2-8 words) cannot reach the
  // long-text threshold, so the bar scales with length but English words must be absent or outweighed.
  const minScore = tokens.length <= 4 ? 1.0 : tokens.length <= 8 ? 1.8 : 2.2;
  if (best && best.score >= minScore && best.score >= enHits + 0.5 && (tokens.length > 8 || enHits === 0 || best.score >= enHits * 2)) {
    const isCodeMixed = enHits >= 2 && best.score >= 2.5;
    return {
      code: isCodeMixed ? `${best.pack.code}-en` : best.pack.code,
      name: isCodeMixed ? `${best.pack.name}-English (Mixed)` : best.pack.name,
      confidence: Number(Math.min(0.95, 0.58 + best.score * 0.06).toFixed(3)),
      isCodeMixed,
      scriptDetected: 'Latin',
    };
  }
  return null;
}

/**
 * Lightweight no-space segmentation for zh/ja using Intl.Segmenter when available,
 * falling back cleanly to sliding character n-grams.
 */
export function segmentNoSpaceText(text: string, langCode: string): string[] {
  const baseLang = langCode.split('-')[0];
  try {
    const Seg = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: 'word' }) => { segment(s: string): Iterable<{ segment: string; isWordLike?: boolean }> } }).Segmenter;
    if (Seg) {
      const seg = new Seg(baseLang, { granularity: 'word' });
      const words: string[] = [];
      for (const part of seg.segment(text)) {
        const s = part.segment.trim();
        if (s && part.isWordLike !== false) words.push(s);
      }
      if (words.length > 0) return words;
    }
  } catch {
    // fall back to n-grams
  }
  const chars = Array.from(text.replace(/[\s，。！？、；：,.!?;:]/g, ''));
  const grams: string[] = [...chars];
  for (let i = 0; i < chars.length - 1; i++) grams.push(chars[i] + chars[i + 1]);
  for (let i = 0; i < chars.length - 2; i++) grams.push(chars[i] + chars[i + 1] + chars[i + 2]);
  return grams;
}

/**
 * Split CJK / international clauses preserving contrast boundaries.
 */
export function getAllInternationalClauseMarkers(): string[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.clauseMarkers);
}

/**
 * Lookup aspect keywords from all 7 international packs merged onto an existing aspect name.
 */
export function getInternationalAspectKeywords(aspect: string): string[] {
  const out: string[] = [];
  for (const pack of INTERNATIONAL_LANGUAGE_PACKS) {
    const kws = pack.aspectKeywords[aspect];
    if (kws) out.push(...kws);
  }
  return out;
}

export function getAllInternationalPositiveWords(): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const p of INTERNATIONAL_LANGUAGE_PACKS) Object.assign(merged, p.positiveWords);
  return merged;
}

export function getAllInternationalNegativeWords(): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const p of INTERNATIONAL_LANGUAGE_PACKS) Object.assign(merged, p.negativeWords);
  return merged;
}

export function getAllInternationalNeutralWords(): string[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.neutralWords);
}

export function getAllInternationalNegations(): string[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.negations);
}

export function getAllInternationalPostNegations(): string[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.postNegations ?? []);
}

export function getAllInternationalIntensifiers(): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const p of INTERNATIONAL_LANGUAGE_PACKS) Object.assign(merged, p.intensifiers);
  return merged;
}

export function getAllInternationalDiminishers(): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const p of INTERNATIONAL_LANGUAGE_PACKS) Object.assign(merged, p.diminishers);
  return merged;
}

export function getAllInternationalPhrases(): LanguagePhraseRule[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.phrases);
}

export function getAllInternationalEmotionCues(emotion: Exclude<EmotionLabel, 'Unknown'>): string[] {
  return INTERNATIONAL_LANGUAGE_PACKS.flatMap((p) => p.emotionCues[emotion] ?? []);
}
