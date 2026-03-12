import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, FileText, ChevronRight, ChevronLeft, Save, 
  Download, CheckCircle, AlertTriangle, Activity, 
  FileSpreadsheet, Trash2, List, Edit, Search, User, Clock,
  Cloud, CloudOff, RefreshCw, BarChart3, PieChart, Users, Building, Briefcase, Monitor, X,
  CheckSquare, ArrowLeft, Shield, Eye, Edit3, LogOut, Lock, Layers, UserPlus, Settings, Key,
  HeartHandshake, Wand2, Info, Cpu
} from 'lucide-react';

// --- CONFIGURACIÓN FIREBASE ---
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, getDoc, onSnapshot, writeBatch, deleteDoc } from 'firebase/firestore';

// ¡OJO! En la Fase 3 de la guía cambiarás este bloque por tus llaves reales de Firebase
const firebaseConfig = {
  apiKey: "AIzaSyAbF7BtzNBKOLREmKYvZXquKntRF2c4gxE",
  authDomain: "sinergia-sp-clinic.firebaseapp.com",
  projectId: "sinergia-sp-clinic",
  storageBucket: "sinergia-sp-clinic.firebasestorage.app",
  messagingSenderId: "742747488439",
  appId: "1:742747488439:web:e5a73a619fa6346f068d32",
  measurementId: "G-BDGWZDDBC7"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = "sinergia-sp";

// --- ROLES Y PERMISOS ---
const ROLES = {
  ADMIN: 'admin',
  ANALYST: 'analyst',
  VIEWER: 'viewer'
};

const ROLE_INFO = {
  [ROLES.ADMIN]: { name: 'Administrador', icon: Shield, color: 'text-purple-600', bg: 'bg-purple-100', border: 'border-purple-200' },
  [ROLES.ANALYST]: { name: 'Analista SP', icon: Edit3, color: 'text-teal-600', bg: 'bg-teal-100', border: 'border-teal-200' },
  [ROLES.VIEWER]: { name: 'Auditor / Gerencia', icon: Eye, color: 'text-blue-600', bg: 'bg-blue-100', border: 'border-blue-200' }
};

// --- UTILIDADES ---
const parseCSV = (str) => {
  const arr = [];
  let quote = false;
  let row = 0, col = 0;
  for (let c = 0; c < str.length; c++) {
    let cc = str[c], nc = str[c+1];
    arr[row] = arr[row] || [];
    arr[row][col] = arr[row][col] || '';
    if (cc === '"' && quote && nc === '"') { arr[row][col] += cc; ++c; continue; }
    if (cc === '"') { quote = !quote; continue; }
    if (cc === ',' && !quote) { ++col; continue; }
    if (cc === '\r' && nc === '\n' && !quote) { ++row; col = 0; ++c; continue; }
    if (cc === '\n' && !quote) { ++row; col = 0; continue; }
    if (cc === '\r' && !quote) { ++row; col = 0; continue; }
    arr[row][col] += cc;
  }
  
  if (arr.length < 2) return [];
  
  const headers = arr[0].map(h => h.trim());
  const data = [];
  
  for (let i = 1; i < arr.length; i++) {
    if (arr[i].length === 1 && arr[i][0] === '') continue; 
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = arr[i][j] ? arr[i][j].trim() : '';
    }
    if (!obj['NUCS']) obj['NUCS'] = `CASO-TEMP-${i}`;
    data.push(obj);
  }
  return data;
};

const getFrequencies = (dataArray, fieldName) => {
  const counts = {};
  dataArray.forEach(item => {
    const val = item[fieldName] || 'Sin especificar';
    counts[val] = (counts[val] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
};

// Datos de prueba
const SAMPLE_DATA = [
  {
    "NUCS": "A2026-68541", "Fecha de ocurrencia del Suceso": "20/02/2026", "Mes de reporte": "Febrero",
    "Nombres y apellidos del paciente": "CUELLAR VELEZ, NICOLAS", "Número de identificación del paciente": "1014890062",
    "Describa el Suceso de Seguridad del Paciente": "SE REPITE TOMA RX DE COLUMNA CERVICAL POR MOVIMIENTO DE PACTE",
    "Grupo de evento trazador": "Procedimientos y/o imágenes diagnósticas", "CARGO REPORTANTE": "TEC RADIOLOGÍA", "Clasificación final": "Incidente"
  },
  {
    "NUCS": "A2026-68542", "Fecha de ocurrencia del Suceso": "20/02/2026", "Mes de reporte": "Febrero",
    "Nombres y apellidos del paciente": "OLARTE CAMACHO, SOLLANGE", "Número de identificación del paciente": "51881685",
    "Describa el Suceso de Seguridad del Paciente": "RX DE TOBILLO INGRESADO AL SISTEMA SIN LATERALIDAD DER / IZQ",
    "Grupo de evento trazador": "Procedimientos y/o imágenes diagnósticas", "CARGO REPORTANTE": "TEC RADIOLOGÍA", "Clasificación final": "Cuasi incidente"
  },
  {
    "NUCS": "A2026-68543", "Fecha de ocurrencia del Suceso": "15/01/2026", "Mes de reporte": "Enero",
    "Nombres y apellidos del paciente": "RODRIGUEZ PEREZ, JUAN", "Número de identificación del paciente": "79885412",
    "Describa el Suceso de Seguridad del Paciente": "PACIENTE INGRESADO CON NUMERO DE DOCUMENTO ERRADO AL SISTEMA DE ADMISIONES",
    "Grupo de evento trazador": "Identificación del paciente", "CARGO REPORTANTE": "AUXILIAR ENFERMERÍA", "Clasificación final": "Incidente"
  }
];

const getEmptyAnalysis = () => ({
  problema: '', lp_paciente: '', lp_tarea_tecnologia: '', lp_individuo: '', lp_equipo: '', 
  lp_ambiente: '', lp_organizacion: '', lp_contexto: '', observaciones: '',
  acciones_inseguras: [
    { descripcion: '', que: '', como: '', quien: '', cuando: '' },
    { descripcion: '', que: '', como: '', quien: '', cuando: '' },
    { descripcion: '', que: '', como: '', quien: '', cuando: '' }
  ]
});

const LONDON_FACTORS = [
  { key: 'lp_paciente', label: 'Paciente', desc: 'Condición clínica, personalidad, lenguaje, problemas sociales/familiares.', icon: User },
  { key: 'lp_tarea_tecnologia', label: 'Tarea y Tecnología', desc: 'Diseño de la tarea, disponibilidad de guías/protocolos, confiabilidad de pruebas.', icon: Monitor },
  { key: 'lp_individuo', label: 'Individuo', desc: 'Conocimientos, habilidades, competencia, salud física y mental del personal.', icon: Activity },
  { key: 'lp_equipo', label: 'Equipo de Trabajo', desc: 'Comunicación, congruencia, liderazgo, soporte, estructura del equipo.', icon: Users },
  { key: 'lp_ambiente', label: 'Factores Ambientales', desc: 'Carga de trabajo, turnos, diseño del área, equipos, mantenimiento.', icon: AlertTriangle },
  { key: 'lp_organizacion', label: 'Organización y Gerencia', desc: 'Recursos financieros, estructura, políticas, cultura organizacional.', icon: Briefcase },
  { key: 'lp_contexto', label: 'Contexto Institucional', desc: 'Factores económicos, regulatorios, marco legal externo.', icon: Building }
];

// --- COMPONENTE PRINCIPAL ---

export default function App() {
  const [user, setUser] = useState(null);

  // --- SISTEMA DE MODALES PERSONALIZADOS ---
  const [customModal, setCustomModal] = useState({ isOpen: false, title: '', message: '', type: 'alert', onConfirm: null });
  const showAlert = (title, message) => setCustomModal({ isOpen: true, title, message, type: 'alert', onConfirm: null });
  const showConfirm = (title, message, onConfirm) => setCustomModal({ isOpen: true, title, message, type: 'confirm', onConfirm });
  const closeCustomModal = () => setCustomModal(prev => ({ ...prev, isOpen: false }));

  // ESTADOS DE USUARIOS Y LOGIN
  const [appUsers, setAppUsers] = useState([]);
  const [loggedProfile, setLoggedProfile] = useState(null);
  const [role, setRole] = useState(null); 
  
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // ESTADOS DE GESTIÓN DE USUARIOS (ADMIN)
  const [newUserName, setNewUserName] = useState('');
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState(ROLES.ANALYST);

  // ESTADO DE CONFIGURACIÓN DEL SISTEMA (API KEY)
  const [systemSettings, setSystemSettings] = useState({ geminiApiKey: '' });
  const [inputApiKey, setInputApiKey] = useState('');

  // ESTADOS DE DATOS
  const [data, setData] = useState([]); 
  const [analyses, setAnalyses] = useState({}); 
  const [activeAnalysis, setActiveAnalysis] = useState(getEmptyAnalysis()); 

  const [currentIndex, setCurrentIndex] = useState(0);
  const [view, setView] = useState('dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [trazadorFilter, setTrazadorFilter] = useState(null);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [saveStatus, setSaveStatus] = useState(false);
  
  const [showExportModal, setShowExportModal] = useState(false); 
  const [exportView, setExportView] = useState('menu'); 
  const [selectedExportNUCS, setSelectedExportNUCS] = useState([]);

  // ESTADOS PARA ANÁLISIS EN LOTE
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [selectedBatchNUCS, setSelectedBatchNUCS] = useState([]);

  // ESTADO PARA IA
  const [isAnalyzingAI, setIsAnalyzingAI] = useState(false);

  const fileInputRef = useRef(null);

  // 1. Inicializar Autenticación (Firebase)
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        console.error("Error de autenticación Firebase:", e);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // 2. Sincronización de Usuarios y Configuración
  useEffect(() => {
    if (!user) return;
    
    // Sincronizar usuarios
    const usersRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_app_users');
    const unsubscribeUsers = onSnapshot(usersRef, (snapshot) => {
      const usersList = [];
      snapshot.forEach(doc => usersList.push({ id: doc.id, ...doc.data() }));
      
      // Crear Admin por defecto si la colección está vacía
      if (usersList.length === 0) {
        const defaultAdmin = { username: 'admin', password: '123', role: ROLES.ADMIN, name: 'Administrador SP' };
        setDoc(doc(usersRef, 'admin'), defaultAdmin);
        usersList.push({ id: 'admin', ...defaultAdmin });
      }
      
      setAppUsers(usersList);
      setIsLoading(false);
    }, (error) => {
      console.error("Error obteniendo usuarios:", error);
      setIsLoading(false);
    });

    // Cargar configuración del sistema (API Key)
    const loadSettings = async () => {
       try {
           const settingsDoc = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'sp_app_settings', 'general'));
           if (settingsDoc.exists()) {
               setSystemSettings(settingsDoc.data());
               setInputApiKey(settingsDoc.data().geminiApiKey || '');
           }
       } catch (error) {
           console.error("Error cargando configuración:", error);
       }
    };
    loadSettings();

    return () => unsubscribeUsers();
  }, [user]);

  // 3. Sincronización de Eventos (Solo si hay un usuario logueado en la app)
  useEffect(() => {
    if (!user || !role) return;

    const eventsRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_events_collab');
    const unsubscribeEvents = onSnapshot(eventsRef, (snapshot) => {
      const loadedData = [];
      const loadedAnalyses = {};
      
      snapshot.forEach(doc => {
        const item = doc.data();
        if (item.eventData) loadedData.push(item.eventData);
        // Usar doc.id garantiza que encontramos el análisis exacto
        if (item.analysis) loadedAnalyses[doc.id] = item.analysis;
      });
      
      loadedData.sort((a, b) => a['NUCS'].localeCompare(b['NUCS']));
      setData(loadedData);
      setAnalyses(loadedAnalyses);
    }, (error) => {
      console.error("Error obteniendo eventos:", error);
    });

    return () => unsubscribeEvents();
  }, [user, role]);

  const analysisList = trazadorFilter 
    ? data.filter(d => d['Grupo de evento trazador'] === trazadorFilter) 
    : data;
  
  const safeIndex = Math.min(currentIndex, Math.max(0, analysisList.length - 1));
  const currentRecord = analysisList[safeIndex];

  // EFECTO CORREGIDO PARA SINCRONIZAR EL FORMULARIO
  useEffect(() => {
    if (view === 'analysis' && currentRecord && !isBatchMode) {
      const nucs = currentRecord['NUCS'];
      const loaded = analyses[nucs] || {};
      setActiveAnalysis({
        ...getEmptyAnalysis(),
        ...loaded,
        acciones_inseguras: loaded.acciones_inseguras || getEmptyAnalysis().acciones_inseguras
      });
    }
  }, [currentRecord?.NUCS, isBatchMode, analyses, view]); 

  useEffect(() => {
    if (role && view !== 'users') { 
      if (data.length === 0 && role === ROLES.ADMIN) {
        setView('upload');
      } else if (data.length === 0 && role !== ROLES.ADMIN) {
        setView('waiting'); 
      } else if (view === 'upload' && data.length > 0) {
        setView('dashboard');
      }
    }
  }, [role, data.length, view]);

  useEffect(() => {
    if (view !== 'pending' && view !== 'analysis') {
      setIsBatchMode(false);
      setSelectedBatchNUCS([]);
    }
  }, [view]);

  // --- LÓGICA DE LOGIN ---
  const handleLogin = (e) => {
    e.preventDefault();
    setLoginError('');
    
    if (!loginUsername || !loginPassword) {
      setLoginError('Por favor ingresa usuario y contraseña.');
      return;
    }

    const foundUser = appUsers.find(u => u.username === loginUsername && u.password === loginPassword);
    
    if (foundUser) {
      setLoggedProfile(foundUser);
      setRole(foundUser.role);
      setLoginUsername('');
      setLoginPassword('');
    } else {
      setLoginError('Usuario o contraseña incorrectos.');
    }
  };

  const handleLogout = () => {
    setRole(null);
    setLoggedProfile(null);
    setView('dashboard');
  };

  // --- LÓGICA DE GESTIÓN DE USUARIOS Y CONFIGURACIÓN (ADMIN) ---
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserUsername || !newUserPassword || !newUserName) {
      showAlert("Campos Incompletos", "Por favor completa todos los campos del usuario.");
      return;
    }
    
    const formattedUsername = newUserUsername.toLowerCase().trim();

    if (appUsers.some(u => u.username === formattedUsername)) {
      showAlert("Usuario Existente", "El nombre de usuario ya existe. Elige otro.");
      return;
    }

    const usersRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_app_users');
    try {
      await setDoc(doc(usersRef, formattedUsername), {
        name: newUserName,
        username: formattedUsername,
        password: newUserPassword,
        role: newUserRole
      });
      
      setNewUserName('');
      setNewUserUsername('');
      setNewUserPassword('');
      setNewUserRole(ROLES.ANALYST);
      showAlert("Éxito", "Usuario creado exitosamente.");
    } catch (error) {
      console.error("Error creando usuario:", error);
    }
  };

  const handleDeleteUser = async (username) => {
    if (username === 'admin') {
      showAlert("Acción no permitida", "No se puede eliminar el usuario administrador por defecto.");
      return;
    }
    if (username === loggedProfile.username) {
      showAlert("Acción no permitida", "No puedes eliminar tu propio usuario mientras estás conectado.");
      return;
    }

    showConfirm(
      "Eliminar Usuario",
      `¿Estás seguro de eliminar el acceso para el usuario: ${username}?`,
      async () => {
        const usersRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_app_users');
        try {
          await deleteDoc(doc(usersRef, username));
        } catch (error) {
          console.error("Error eliminando usuario:", error);
        }
      }
    );
  };

  const handleSaveSettings = async (e) => {
     e.preventDefault();
     try {
         const settingsRef = doc(db, 'artifacts', appId, 'public', 'data', 'sp_app_settings', 'general');
         await setDoc(settingsRef, { geminiApiKey: inputApiKey }, { merge: true });
         setSystemSettings({ ...systemSettings, geminiApiKey: inputApiKey });
         showAlert("Éxito", "La configuración del sistema se ha guardado correctamente.");
     } catch(error) {
         console.error("Error guardando settings:", error);
         showAlert("Error", "No se pudo guardar la configuración.");
     }
  };

  const updateAccionInsegura = (index, field, value) => {
    const fallbackAcciones = getEmptyAnalysis().acciones_inseguras;
    const nuevasAcciones = [...(activeAnalysis.acciones_inseguras || fallbackAcciones)];
    nuevasAcciones[index] = { ...nuevasAcciones[index], [field]: value };
    setActiveAnalysis({ ...activeAnalysis, acciones_inseguras: nuevasAcciones });
    setSaveStatus(false);
  };

  // --- MÉTODOS DE BASE DE DATOS EVENTOS ---
  const processAndUploadData = async (parsedData) => {
    if (!user || role !== ROLES.ADMIN) return;
    setIsUploading(true);
    
    const eventsRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_events_collab');
    try {
      const batch = writeBatch(db);
      parsedData.forEach(record => {
         const docRef = doc(eventsRef, record['NUCS']);
         batch.set(docRef, { eventData: record }, { merge: true }); 
      });
      await batch.commit();
      setView('dashboard');
    } catch (error) {
       console.error("Fallo al subir a Firebase", error);
       showAlert("Error de Conexión", "Hubo un error al guardar los datos en la nube.");
    }
    setIsUploading(false);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target.result;
      const parsedData = parseCSV(text);
      if (parsedData.length > 0) {
        await processAndUploadData(parsedData);
      } else {
        showAlert("Archivo Inválido", "No se pudo leer el archivo o está vacío.");
      }
    };
    reader.readAsText(file);
  };

  const loadSampleData = async () => {
    await processAndUploadData(SAMPLE_DATA);
  };

  const handleSave = async () => {
    if ((!currentRecord && !isBatchMode) || !user || role === ROLES.VIEWER) return; 
    
    const analysisToSave = {
      ...activeAnalysis,
      problema: (activeAnalysis.problema || '').toUpperCase(),
      lp_paciente: (activeAnalysis.lp_paciente || '').toUpperCase(),
      lp_tarea_tecnologia: (activeAnalysis.lp_tarea_tecnologia || '').toUpperCase(),
      lp_individuo: (activeAnalysis.lp_individuo || '').toUpperCase(),
      lp_equipo: (activeAnalysis.lp_equipo || '').toUpperCase(),
      lp_ambiente: (activeAnalysis.lp_ambiente || '').toUpperCase(),
      lp_organizacion: (activeAnalysis.lp_organizacion || '').toUpperCase(),
      lp_contexto: (activeAnalysis.lp_contexto || '').toUpperCase(),
      observaciones: (activeAnalysis.observaciones || '').toUpperCase(),
      acciones_inseguras: (activeAnalysis.acciones_inseguras || []).map(acc => ({
        descripcion: (acc.descripcion || '').toUpperCase(),
        que: (acc.que || '').toUpperCase(),
        como: (acc.como || '').toUpperCase(),
        quien: (acc.quien || '').toUpperCase(),
        cuando: acc.cuando || '' 
      }))
    };

    const eventsRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_events_collab');
    
    try {
      if (isBatchMode) {
        const batch = writeBatch(db);
        selectedBatchNUCS.forEach(nucs => {
          const docRef = doc(eventsRef, nucs);
          batch.set(docRef, { analysis: analysisToSave }, { merge: true });
        });
        await batch.commit();
        setSaveStatus(true);
        setTimeout(() => {
          setSaveStatus(false);
          setIsBatchMode(false);
          setSelectedBatchNUCS([]);
          setView('pending');
        }, 2000);

      } else {
        const docRef = doc(eventsRef, currentRecord['NUCS']);
        await setDoc(docRef, { analysis: analysisToSave }, { merge: true });
        setActiveAnalysis(analysisToSave); 
        setSaveStatus(true);
        setTimeout(() => setSaveStatus(false), 3000);
      }
    } catch (error) {
      console.error("Error al guardar en Firebase:", error);
    }
  };

  const clearCurrentAnalysis = async () => {
    if (isBatchMode) {
      showAlert("Acción no permitida", "La limpieza de análisis no está disponible en el modo de edición en lote.");
      return;
    }
    if (!currentRecord || !user || role !== ROLES.ADMIN) return; 

    showConfirm(
      "Borrar Análisis de la Nube",
      "¿Estás seguro de querer borrar el análisis de este evento para TODOS los usuarios?",
      async () => {
        const eventsRef = collection(db, 'artifacts', appId, 'public', 'data', 'sp_events_collab');
        const docRef = doc(eventsRef, currentRecord['NUCS']);
        try {
          await setDoc(docRef, { analysis: null }, { merge: true });
          setActiveAnalysis(getEmptyAnalysis());
          setSaveStatus(false);
        } catch (error) {
          console.error("Error limpiando análisis:", error);
        }
      }
    );
  };

  const downloadCSV = (filename, csvRows) => {
    const blob = new Blob([csvRows.join("\n")], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const generateCSVRows = (recordsToExport) => {
    const headers = [
      "NUCS", "Fecha Evento", "Paciente", "ID Paciente", "Clasificación", "Descripción Original",
      "Problema Definido", 
      "F. Paciente", "F. Tarea y Tecnología", "F. Individuo", "F. Equipo", "F. Ambientales", "F. Org. y Gerencia", "F. Contexto",
      "Acción Insegura 1", "Plan 1: Qué", "Plan 1: Cómo", "Plan 1: Quién", "Plan 1: Cuándo",
      "Acción Insegura 2", "Plan 2: Qué", "Plan 2: Cómo", "Plan 2: Quién", "Plan 2: Cuándo",
      "Acción Insegura 3", "Plan 3: Qué", "Plan 3: Cómo", "Plan 3: Quién", "Plan 3: Cuándo",
      "Observaciones"
    ];

    const csvRows = [headers.join(",")];

    recordsToExport.forEach(record => {
      const nucs = record['NUCS'];
      const an = analyses[nucs] || {};
      const row = [
        nucs, record['Fecha de ocurrencia del Suceso'] || '',
        `"${(record['Nombres y apellidos del paciente'] || '').replace(/"/g, '""')}"`, record['Número de identificación del paciente'] || '',
        record['Clasificación final'] || '', `"${(record['Describa el Suceso de Seguridad del Paciente'] || '').replace(/"/g, '""')}"`,
        `"${(an.problema || '').replace(/"/g, '""')}"`, `"${(an.lp_paciente || '').replace(/"/g, '""')}"`,
        `"${(an.lp_tarea_tecnologia || '').replace(/"/g, '""')}"`, `"${(an.lp_individuo || '').replace(/"/g, '""')}"`,
        `"${(an.lp_equipo || '').replace(/"/g, '""')}"`, `"${(an.lp_ambiente || '').replace(/"/g, '""')}"`,
        `"${(an.lp_organizacion || '').replace(/"/g, '""')}"`, `"${(an.lp_contexto || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[0]?.descripcion) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[0]?.que) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[0]?.como) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[0]?.quien) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[0]?.cuando) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[1]?.descripcion) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[1]?.que) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[1]?.como) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[1]?.quien) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[1]?.cuando) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[2]?.descripcion) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[2]?.que) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[2]?.como) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[2]?.quien) || '').replace(/"/g, '""')}"`,
        `"${((an.acciones_inseguras && an.acciones_inseguras[2]?.cuando) || '').replace(/"/g, '""')}"`,
        `"${(an.observaciones || '').replace(/"/g, '""')}"`
      ];
      csvRows.push(row.join(","));
    });
    return csvRows;
  };

  const exportTodosLosEventos = () => {
    if (data.length === 0) return;
    const csvRows = generateCSVRows(data.filter(r => analyses[r['NUCS']])); 
    downloadCSV("Analisis_ProtocoloLondres_Todos.csv", csvRows);
    setShowExportModal(false);
  };

  const exportSeleccionados = () => {
    if (selectedExportNUCS.length === 0) {
      showAlert("Exportar Eventos", "Por favor selecciona al menos un evento para exportar.");
      return;
    }
    const recordsToExport = data.filter(r => selectedExportNUCS.includes(r['NUCS']));
    const csvRows = generateCSVRows(recordsToExport);
    downloadCSV("Analisis_ProtocoloLondres_Seleccionados.csv", csvRows);
    setShowExportModal(false);
  };

  const exportTotalPorMes = () => {
    if (data.length === 0) return;
    const agrupadoPorMes = {};
    data.forEach(record => {
      const mes = record['Mes de reporte'] || record['MES'] || 'Sin clasificar';
      if (!agrupadoPorMes[mes]) { agrupadoPorMes[mes] = { total: 0, analizados: 0, pendientes: 0 }; }
      agrupadoPorMes[mes].total += 1;
      if (isRecordAnalyzed(record['NUCS'])) { agrupadoPorMes[mes].analizados += 1; } 
      else { agrupadoPorMes[mes].pendientes += 1; }
    });
    const csvRows = ["Mes,Total Eventos,Analizados,Pendientes"];
    Object.keys(agrupadoPorMes).forEach(mes => {
      const stats = agrupadoPorMes[mes];
      csvRows.push(`${mes},${stats.total},${stats.analizados},${stats.pendientes}`);
    });
    downloadCSV("Total_Eventos_Por_Mes.csv", csvRows);
    setShowExportModal(false);
  };

  const exportEventoActual = () => {
    if (view !== 'analysis' || !currentRecord || isBatchMode) {
      showAlert("Exportar Evento", "Por favor ve a la pestaña de 'Análisis' en modo individual y asegúrate de tener un evento seleccionado para usar esta opción.");
      setShowExportModal(false);
      return;
    }
    const nucs = currentRecord['NUCS'];
    const an = analyses[nucs] || {};
    const rows = [
      ["CAMPO", "VALOR"],
      ["NUCS", nucs], ["Fecha de ocurrencia", currentRecord['Fecha de ocurrencia del Suceso'] || ''],
      ["Paciente", `"${(currentRecord['Nombres y apellidos del paciente'] || '').replace(/"/g, '""')}"`],
      ["Identificación", currentRecord['Número de identificación del paciente'] || ''],
      ["Clasificación Final", currentRecord['Clasificación final'] || ''],
      ["Descripción Reportada", `"${(currentRecord['Describa el Suceso de Seguridad del Paciente'] || '').replace(/"/g, '""')}"`],
      ["", ""], ["--- ANÁLISIS PROTOCOLO DE LONDRES ---", ""],
      ["Problema Definido / Falla Activa", `"${(an.problema || '').replace(/"/g, '""')}"`],
      ["Factor: Paciente", `"${(an.lp_paciente || '').replace(/"/g, '""')}"`],
      ["Factor: Tarea y Tecnología", `"${(an.lp_tarea_tecnologia || '').replace(/"/g, '""')}"`],
      ["Factor: Individuo", `"${(an.lp_individuo || '').replace(/"/g, '""')}"`],
      ["Factor: Equipo de Trabajo", `"${(an.lp_equipo || '').replace(/"/g, '""')}"`],
      ["Factor: Ambientales", `"${(an.lp_ambiente || '').replace(/"/g, '""')}"`],
      ["Factor: Organización y Gerencia", `"${(an.lp_organizacion || '').replace(/"/g, '""')}"`],
      ["Factor: Contexto Institucional", `"${(an.lp_contexto || '').replace(/"/g, '""')}"`],
      ["", ""]
    ];

    if (an.acciones_inseguras) {
      an.acciones_inseguras.forEach((acc, idx) => {
        if (acc.descripcion || acc.que) {
          rows.push([`--- ACCIÓN INSEGURA ${idx + 1} ---`, ""]);
          rows.push([`Descripción Acción Insegura`, `"${(acc.descripcion || '').replace(/"/g, '""')}"`]);
          rows.push([`Plan: ¿QUÉ?`, `"${(acc.que || '').replace(/"/g, '""')}"`]);
          rows.push([`Plan: ¿CÓMO?`, `"${(acc.como || '').replace(/"/g, '""')}"`]);
          rows.push([`Plan: ¿QUIÉN?`, `"${(acc.quien || '').replace(/"/g, '""')}"`]);
          rows.push([`Plan: ¿CUÁNDO?`, `"${(acc.cuando || '').replace(/"/g, '""')}"`]);
          rows.push(["", ""]);
        }
      });
    }

    rows.push(["--- OBSERVACIONES ---", ""]);
    rows.push(["Observaciones Varias", `"${(an.observaciones || '').replace(/"/g, '""')}"`]);

    const csvRows = rows.map(r => r.join(","));
    downloadCSV(`Reporte_Investigacion_${nucs}.csv`, csvRows);
    setShowExportModal(false);
  };

  const isRecordAnalyzed = (nucs) => {
    const an = analyses[nucs];
    if (!an) return false;
    const tieneAcciones = an.acciones_inseguras && an.acciones_inseguras.some(acc => acc.descripcion?.trim().length > 0 || acc.que?.trim().length > 0);
    return (
      tieneAcciones || 
      (an.problema && an.problema.trim().length > 0) || 
      (an.lp_paciente && an.lp_paciente.trim().length > 0) ||
      (an.lp_equipo && an.lp_equipo.trim().length > 0) ||
      (an.observaciones && an.observaciones.trim().length > 0)
    );
  };

  const jumpToRecord = (nucs) => {
    setTrazadorFilter(null);
    setIsBatchMode(false);
    setSelectedBatchNUCS([]);
    const index = data.findIndex(d => d['NUCS'] === nucs);
    if (index !== -1) {
      setCurrentIndex(index);
      setView('analysis');
      setSaveStatus(false);
      setSearchTerm('');
      
      const loaded = analyses[nucs] || {};
      setActiveAnalysis({
        ...getEmptyAnalysis(),
        ...loaded,
        acciones_inseguras: loaded.acciones_inseguras || getEmptyAnalysis().acciones_inseguras
      });
    }
  };

  const handleToggleSelectExport = (nucs) => {
    if (selectedExportNUCS.includes(nucs)) {
      setSelectedExportNUCS(selectedExportNUCS.filter(id => id !== nucs));
    } else {
      setSelectedExportNUCS([...selectedExportNUCS, nucs]);
    }
  };

  const handleToggleBatchSelect = (nucs) => {
    if (selectedBatchNUCS.includes(nucs)) {
      setSelectedBatchNUCS(selectedBatchNUCS.filter(id => id !== nucs));
    } else {
      setSelectedBatchNUCS([...selectedBatchNUCS, nucs]);
    }
  };

  const handleSelectAllBatch = () => {
    if (selectedBatchNUCS.length === pendingRecords.length) {
      setSelectedBatchNUCS([]);
    } else {
      setSelectedBatchNUCS(pendingRecords.map(r => r['NUCS']));
    }
  };

  const startBatchAnalysis = () => {
    if (selectedBatchNUCS.length === 0) return;
    setIsBatchMode(true);
    setActiveAnalysis(getEmptyAnalysis());
    setView('analysis');
  };

  // --- FUNCIÓN PARA LIMPIAR EL FORMULARIO LOCALMENTE ---
  const handleClearForm = () => {
    showConfirm(
      "Limpiar Formulario", 
      "¿Estás seguro de que deseas limpiar todos los campos? Esto no borrará los datos en la nube, solo vaciará la pantalla actual.",
      () => {
        setActiveAnalysis(getEmptyAnalysis());
        setSaveStatus(false);
      }
    );
  };

  // --- LÓGICA DE INTELIGENCIA ARTIFICIAL (GEMINI) ---
  const handleAnalyzeWithAI = async () => {
    if ((!currentRecord && !isBatchMode) || isViewer) return;
    
    // NOTA: Aquí se leería la API Key de Firebase si el usuario la ha guardado en el Panel de Ajustes
    const actualApiKey = systemSettings?.geminiApiKey || ""; 
    
    if (!actualApiKey || actualApiKey.trim() === '') {
        showAlert(
            "Configuración Necesaria", 
            "Para utilizar la Inteligencia Artificial en el entorno final, el Administrador debe configurar una API Key de Gemini válida en el Panel de Accesos."
        );
        return;
    }

    setIsAnalyzingAI(true);

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${actualApiKey}`;

    let eventDescriptions = [];
    if (isBatchMode) {
      eventDescriptions = selectedBatchNUCS.map(nucs => {
        const rec = data.find(r => r['NUCS'] === nucs);
        return rec ? `Contexto (${rec['Grupo de evento trazador']}): ${rec['Describa el Suceso de Seguridad del Paciente']}` : '';
      }).filter(Boolean);
    } else {
      eventDescriptions.push(`Contexto (${currentRecord['Grupo de evento trazador']}): ${currentRecord['Describa el Suceso de Seguridad del Paciente']}`);
    }

    const systemPrompt = `Actúa como un experto referente en Calidad en Salud y Seguridad del Paciente.
Aplica la metodología del Protocolo de Londres para investigar incidentes clínicos. 
Genera un análisis estructurado, profesional y conciso. Infiere los posibles factores contributivos basándote estrictamente en el contexto dado.

IMPORTANTE: Tu tarea es ÚNICAMENTE analizar los factores contributivos y definir el problema. NO propongas planes de acción ni acciones inseguras.

Devuelve ÚNICAMENTE un objeto JSON válido con EXACTAMENTE la siguiente estructura (todas las claves en minúscula). No devuelvas ningún otro texto, ni etiquetas markdown:
{
  "problema": "Definición clara de la falla activa o problema principal",
  "lp_paciente": "Factores del paciente (condición, etc. Deja vacío si no aplica)",
  "lp_tarea_tecnologia": "Factores de tarea y tecnología",
  "lp_individuo": "Factores del individuo",
  "lp_equipo": "Factores de equipo de trabajo",
  "lp_ambiente": "Factores ambientales",
  "lp_organizacion": "Factores de organización y gerencia",
  "lp_contexto": "Factores de contexto institucional"
}`;

    const userQuery = `Analiza la siguiente descripción de un suceso de seguridad (o grupo de sucesos similares):\n"${eventDescriptions.join(' | ')}"`;

    const payload = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userQuery }] }],
      generationConfig: { 
        responseMimeType: "application/json"
      }
    };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
          const errData = await response.json();
          let errorMsg = `Error ${response.status}`;
          if (response.status === 400 && errData?.error?.message?.includes('API key not valid')) {
              throw new Error("La API Key configurada no es válida. Por favor, verifica en el Panel de Accesos.");
          }
          throw new Error(errData?.error?.message || errorMsg);
      }

      const apiData = await response.json();
      const resultText = apiData.candidates?.[0]?.content?.parts?.[0]?.text;

      if (resultText) {
        const cleanJsonText = resultText.replace(/```json/gi, '').replace(/```/g, '').trim();
        const parsedResult = JSON.parse(cleanJsonText);
        
        const newAnalysis = {
          ...activeAnalysis,
          problema: parsedResult.problema || '',
          lp_paciente: parsedResult.lp_paciente || '',
          lp_tarea_tecnologia: parsedResult.lp_tarea_tecnologia || '',
          lp_individuo: parsedResult.lp_individuo || '',
          lp_equipo: parsedResult.lp_equipo || '',
          lp_ambiente: parsedResult.lp_ambiente || '',
          lp_organizacion: parsedResult.lp_organizacion || '',
          lp_contexto: parsedResult.lp_contexto || ''
        };
        
        setActiveAnalysis(newAnalysis);
        setSaveStatus(false); 
      } else {
        throw new Error("No se recibió texto en la respuesta de la IA.");
      }
    } catch (error) {
      console.error("Error analizando con IA:", error);
      showAlert("Falla de Conexión IA", `No se pudo procesar la solicitud. ${error.message}`);
    } finally {
      setIsAnalyzingAI(false);
    }
  };

  const analyzedRecords = data.filter(record => isRecordAnalyzed(record['NUCS']));
  const pendingRecords = data.filter(record => !isRecordAnalyzed(record['NUCS']));
  const progressCount = analyzedRecords.length;
  const progressPercentage = data.length > 0 ? Math.round((progressCount / data.length) * 100) : 0;

  const filteredData = data.filter(record => {
    const term = searchTerm.toLowerCase();
    const nucs = (record['NUCS'] || '').toLowerCase();
    const name = (record['Nombres y apellidos del paciente'] || '').toLowerCase();
    const id = (record['Número de identificación del paciente'] || '').toString().toLowerCase();
    const desc = (record['Describa el Suceso de Seguridad del Paciente'] || '').toLowerCase();
    return nucs.includes(term) || name.includes(term) || id.includes(term) || desc.includes(term);
  });

  const classFrequencies = getFrequencies(data, 'Clasificación final');
  const trazadorFrequencies = getFrequencies(data, 'Grupo de evento trazador');
  const cargoFrequencies = getFrequencies(data, 'CARGO REPORTANTE').slice(0, 5);

  // --- RENDERIZADO ---

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <RefreshCw className="animate-spin text-teal-600 mb-4" size={40} />
        <h2 className="text-xl font-bold text-slate-700">Iniciando plataforma...</h2>
      </div>
    );
  }

  if (!role) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-teal-500 rounded-full mix-blend-multiply filter blur-3xl opacity-20"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl opacity-20"></div>
        
        <div className="bg-white rounded-2xl shadow-2xl p-8 sm:p-10 max-w-md w-full relative z-10">
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 bg-teal-100 text-teal-600 rounded-2xl flex items-center justify-center mb-4 shadow-inner">
              <HeartHandshake size={32} />
            </div>
            <h1 className="text-3xl font-black text-slate-800">Sinergia SP</h1>
            <p className="text-slate-500 mt-2 text-sm">Ingresa tus credenciales para acceder a la matriz de análisis causal.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Usuario</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="text" 
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all outline-none"
                  placeholder="Nombre de usuario"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                />
              </div>
            </div>
            
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Contraseña</label>
              <div className="relative">
                <Key className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="password" 
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all outline-none"
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>
            </div>

            {loginError && (
              <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm flex items-center gap-2 border border-red-100">
                <AlertTriangle size={16} /> {loginError}
              </div>
            )}

            <button type="submit" className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-xl transition-colors shadow-md hover:shadow-lg flex items-center justify-center gap-2">
              Ingresar <ChevronRight size={18} />
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-100 text-center text-xs text-slate-400">
            <p>¿Primera vez? Credenciales por defecto:</p>
            <p className="mt-1 font-mono bg-slate-100 py-1 px-2 rounded inline-block text-slate-600">admin / 123</p>
          </div>
        </div>
        
        {customModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
              <div className="p-6">
                <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
                  {customModal.type === 'confirm' ? <Info className="text-amber-500" /> : <AlertTriangle className="text-teal-500" />}
                  {customModal.title}
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">{customModal.message}</p>
              </div>
              <div className="bg-slate-50 p-4 flex justify-end gap-3 border-t border-slate-200">
                {customModal.type === 'confirm' && (
                  <button onClick={closeCustomModal} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-200 font-bold text-sm transition-colors">
                    Cancelar
                  </button>
                )}
                <button 
                  onClick={() => {
                    if (customModal.onConfirm) customModal.onConfirm();
                    closeCustomModal();
                  }} 
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm transition-colors shadow-sm"
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (view === 'upload' && role === ROLES.ADMIN) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-lg w-full text-center relative overflow-hidden">
          {isUploading && (
            <div className="absolute inset-0 bg-white/90 z-10 flex flex-col items-center justify-center backdrop-blur-sm">
              <Cloud className="animate-bounce text-teal-600 mb-4" size={48} />
              <p className="text-lg font-bold text-slate-800">Subiendo a la nube...</p>
            </div>
          )}
          <div className="mx-auto w-20 h-20 bg-teal-100 text-teal-600 rounded-full flex items-center justify-center mb-6">
            <HeartHandshake size={40} />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">Sinergia SP</h1>
          <p className="text-slate-500 mb-6">Sube el archivo Excel (CSV) para iniciar el mes.</p>
          
          <div className="space-y-4">
            <button onClick={() => fileInputRef.current.click()} className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white py-4 px-6 rounded-xl font-bold transition-colors shadow-sm">
              <FileSpreadsheet size={20} /> Cargar archivo CSV (Hoja 1)
            </button>
            <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
            <button onClick={loadSampleData} className="w-full flex items-center justify-center gap-2 bg-white border-2 border-slate-200 hover:border-teal-500 hover:text-teal-600 text-slate-600 py-3 px-6 rounded-xl font-bold transition-all">
              <FileText size={20} /> Usar datos de prueba
            </button>
            
            <div className="pt-4 border-t border-slate-100 flex justify-between">
               <button onClick={() => setView('users')} className="text-sm font-bold text-indigo-600 hover:underline flex items-center gap-1"><Users size={14}/> Gestionar Accesos</button>
               <button onClick={handleLogout} className="text-sm text-slate-400 hover:text-slate-600 flex items-center gap-1"><LogOut size={14}/> Salir</button>
            </div>
          </div>
        </div>
        
        {customModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col">
              <div className="p-6">
                <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
                  {customModal.type === 'confirm' ? <Info className="text-amber-500" /> : <AlertTriangle className="text-teal-500" />}
                  {customModal.title}
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">{customModal.message}</p>
              </div>
              <div className="bg-slate-50 p-4 flex justify-end gap-3 border-t border-slate-200">
                {customModal.type === 'confirm' && (
                  <button onClick={closeCustomModal} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-200 font-bold text-sm transition-colors">
                    Cancelar
                  </button>
                )}
                <button 
                  onClick={() => {
                    if (customModal.onConfirm) customModal.onConfirm();
                    closeCustomModal();
                  }} 
                  className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm transition-colors shadow-sm"
                >
                  Aceptar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (view === 'waiting') {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4 text-center">
        <Clock className="text-slate-300 mb-4" size={64} />
        <h2 className="text-2xl font-bold text-slate-700 mb-2">Esperando datos...</h2>
        <p className="text-slate-500 max-w-md mb-8">La base de datos está vacía. Por favor, espera a que el Administrador de Seguridad del Paciente cargue el reporte del mes.</p>
        <button onClick={handleLogout} className="flex items-center gap-2 bg-slate-200 hover:bg-slate-300 text-slate-700 px-6 py-2 rounded-lg font-medium transition-colors">
          <LogOut size={16} /> Cerrar Sesión
        </button>
      </div>
    );
  }

  const isViewer = role === ROLES.VIEWER;
  const roleConfig = ROLE_INFO[role];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans relative pb-20 sm:pb-0">
      
      {customModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2">
                {customModal.type === 'confirm' ? <Info className="text-amber-500" /> : <AlertTriangle className="text-teal-500" />}
                {customModal.title}
              </h3>
              <p className="text-slate-600 text-sm leading-relaxed">{customModal.message}</p>
            </div>
            <div className="bg-slate-50 p-4 flex justify-end gap-3 border-t border-slate-200">
              {customModal.type === 'confirm' && (
                <button onClick={closeCustomModal} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-200 font-bold text-sm transition-colors">
                  Cancelar
                </button>
              )}
              <button 
                onClick={() => {
                  if (customModal.onConfirm) customModal.onConfirm();
                  closeCustomModal();
                }} 
                className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm transition-colors shadow-sm"
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER PRINCIPAL */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col xl:flex-row items-center justify-between sticky top-0 z-10 shadow-sm gap-4">
        <div className="flex items-center justify-between w-full xl:w-auto">
          <div className="flex items-center gap-3">
            <div className="bg-teal-600 text-white p-2 rounded-lg hidden sm:block">
              <HeartHandshake size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800 leading-tight">Sinergia SP</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`flex items-center gap-1 text-[10px] font-bold ${roleConfig.color} ${roleConfig.bg} px-1.5 py-0.5 rounded border ${roleConfig.border}`}>
                  <roleConfig.icon size={10} /> {loggedProfile?.name || roleConfig.name}
                </span>
                <span className="flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded border border-emerald-100">
                  <Cloud size={10} /> EN LÍNEA
                </span>
              </div>
            </div>
          </div>
          <button onClick={handleLogout} className="xl:hidden p-2 text-slate-400 hover:text-red-500 bg-slate-100 rounded-lg"><LogOut size={18} /></button>
        </div>
        
        <div className="flex items-center gap-2 sm:gap-4 w-full xl:w-auto overflow-x-auto pb-2 xl:pb-0 justify-start xl:justify-end no-scrollbar">
          {data.length > 0 && (
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 flex-shrink-0">
              <button onClick={() => setView('dashboard')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${view === 'dashboard' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500 hover:text-slate-700'}`}>
                <BarChart3 size={16} className="hidden sm:inline" /> Dashboard
              </button>
              
              {!isViewer && (
                <button onClick={() => setView('pending')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${view === 'pending' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500 hover:text-slate-700'}`}>
                  <Clock size={16} className="hidden sm:inline" /> Pendientes
                  {pendingRecords.length > 0 && <span className={`ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold ${view === 'pending' ? 'bg-teal-100 text-teal-800' : 'bg-slate-200 text-slate-600'}`}>{pendingRecords.length}</span>}
                </button>
              )}

              <button onClick={() => { if(!currentRecord && !isBatchMode) showAlert("Selección", "Selecciona un evento desde Resumen o Buscar"); else setView('analysis'); }} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${view === 'analysis' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500 hover:text-slate-700'}`}>
                <Activity size={16} className="hidden sm:inline" /> {isViewer ? 'Detalles' : 'Análisis'}
              </button>

              <button onClick={() => setView('review')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${view === 'review' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500 hover:text-slate-700'}`}>
                <List size={16} className="hidden sm:inline" /> Resumen
              </button>
              <button onClick={() => setView('search')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${view === 'search' ? 'bg-white shadow-sm text-teal-700' : 'text-slate-500 hover:text-slate-700'}`}>
                <Search size={16} className="hidden sm:inline" /> Buscar
              </button>
            </div>
          )}

          {role === ROLES.ADMIN && (
            <button 
              onClick={() => setView('users')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all border flex-shrink-0 ${view === 'users' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'}`}
            >
              <Users size={16} /> <span className="hidden sm:inline">Usuarios</span>
            </button>
          )}
          
          {data.length > 0 && (
            <button onClick={() => { setShowExportModal(true); setExportView('menu'); setSelectedExportNUCS([]); }} className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm hover:shadow-md flex-shrink-0">
              <Download size={16} /> <span className="hidden sm:inline">Exportar</span>
            </button>
          )}

          <button onClick={handleLogout} className="hidden xl:flex items-center gap-2 text-slate-400 hover:text-red-500 px-3 py-2 text-sm font-medium transition-colors">Salir <LogOut size={16}/></button>
        </div>
      </header>

      {/* --- PANEL DE GESTIÓN DE USUARIOS Y CONFIGURACIÓN (SOLO ADMIN) --- */}
      {view === 'users' && role === ROLES.ADMIN && (
        <main className="flex-grow p-4 sm:p-6 max-w-7xl mx-auto w-full flex flex-col">
          <div className="mb-6 border-b border-slate-200 pb-4">
            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><Settings className="text-indigo-600" /> Panel de Accesos</h2>
            <p className="text-slate-500 text-sm mt-1">Crea, edita y gestiona quién tiene acceso a la plataforma y qué permisos tiene.</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 space-y-6">
              
              {/* Formulario Crear Usuario */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <UserPlus size={18} className="text-indigo-500" /> Crear Nuevo Usuario
                </h3>
                
                <form onSubmit={handleCreateUser} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nombre Completo</label>
                    <input type="text" required value={newUserName} onChange={e=>setNewUserName(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm" placeholder="Ej. Dr. Carlos Pérez" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Nombre de Usuario (Login)</label>
                    <input type="text" required value={newUserUsername} onChange={e=>setNewUserUsername(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm" placeholder="Ej. cperez" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Contraseña</label>
                    <input type="password" required value={newUserPassword} onChange={e=>setNewUserPassword(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm" placeholder="Mínimo 4 caracteres" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Asignar Rol</label>
                    <select value={newUserRole} onChange={e=>setNewUserRole(e.target.value)} className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-medium">
                      <option value={ROLES.ANALYST}>Analista SP (Edición)</option>
                      <option value={ROLES.VIEWER}>Auditor / Gerencia (Solo Lectura)</option>
                      <option value={ROLES.ADMIN}>Administrador (Control Total)</option>
                    </select>
                  </div>
                  <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg transition-colors mt-2 shadow-sm">
                    Guardar Usuario
                  </button>
                </form>
              </div>

              {/* Configuración Sistema IA */}
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <h3 className="text-lg font-bold text-slate-800 mb-2 flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Cpu size={18} className="text-purple-500" /> Configuración de IA
                </h3>
                <p className="text-xs text-slate-500 mb-4">Pega aquí tu API Key de Gemini para habilitar el autocompletado en los análisis. Esta llave se guardará de forma segura en la base de datos.</p>
                
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Gemini API Key</label>
                    <input 
                       type="password" 
                       value={inputApiKey} 
                       onChange={e=>setInputApiKey(e.target.value)} 
                       className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none text-sm font-mono" 
                       placeholder="AIzaSy..." 
                    />
                  </div>
                  <button type="submit" className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 rounded-lg transition-colors shadow-sm">
                    Guardar API Key
                  </button>
                </form>
              </div>

            </div>

            {/* Lista de Usuarios */}
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                  <h3 className="font-bold text-slate-800">Usuarios Activos ({appUsers.length})</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {appUsers.map(u => {
                    const uRole = ROLE_INFO[u.role] || ROLE_INFO[ROLES.VIEWER];
                    return (
                      <div key={u.username} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold text-slate-800 text-lg">{u.name}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${uRole.bg} ${uRole.color} ${uRole.border}`}>
                              {uRole.name}
                            </span>
                          </div>
                          <p className="text-sm text-slate-500 font-mono">User: {u.username}</p>
                        </div>
                        
                        <div className="flex items-center gap-4">
                          <button 
                            onClick={() => handleDeleteUser(u.username)}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-2 rounded-lg transition-colors"
                            title="Eliminar usuario"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* --- DASHBOARD --- */}
      {view === 'dashboard' && (
        <main className="flex-grow p-4 sm:p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><PieChart className="text-teal-600" /> Tablero de Control</h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5"><p className="text-slate-500 text-sm font-medium mb-1">Total Eventos</p><h3 className="text-3xl font-black text-slate-800">{data.length}</h3></div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 border-b-4 border-b-amber-400"><p className="text-slate-500 text-sm font-medium mb-1">Pendientes</p><h3 className="text-3xl font-black text-amber-500">{pendingRecords.length}</h3></div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 border-b-4 border-b-teal-500"><p className="text-slate-500 text-sm font-medium mb-1">Analizados</p><h3 className="text-3xl font-black text-teal-600">{analyzedRecords.length}</h3></div>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col justify-center">
              <div className="flex justify-between items-end mb-2"><p className="text-slate-500 text-sm font-medium">Avance</p><h3 className="text-2xl font-black text-slate-700">{progressPercentage}%</h3></div>
              <div className="w-full bg-slate-100 rounded-full h-2.5"><div className="bg-emerald-500 h-2.5 rounded-full transition-all duration-1000" style={{ width: `${progressPercentage}%` }}></div></div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 lg:col-span-1 max-h-[400px] flex flex-col">
              <h3 className="text-base font-bold text-slate-800 mb-4 flex items-center gap-2"><Activity size={18} className="text-blue-500"/> Clasificación Final</h3>
              <div className="space-y-4 overflow-y-auto pr-2">
                {classFrequencies.map(([name, count], idx) => {
                  const percentage = Math.round((count / data.length) * 100);
                  const colors = ['bg-blue-500', 'bg-amber-500', 'bg-red-500', 'bg-slate-400'];
                  return (
                    <div key={name}>
                      <div className="flex justify-between text-sm mb-1"><span className="font-medium text-slate-700 truncate pr-2">{name}</span><span className="font-bold text-slate-600">{count} <span className="text-slate-400 font-normal">({percentage}%)</span></span></div>
                      <div className="w-full bg-slate-100 rounded-full h-2"><div className={`${colors[idx % colors.length]} h-2 rounded-full`} style={{ width: `${percentage}%` }}></div></div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 lg:col-span-2 flex flex-col max-h-[400px]">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 flex-shrink-0">
                <AlertTriangle size={18} className="text-orange-500"/> Sucesos agrupados por Evento Trazador
              </h3>
              <p className="text-xs text-slate-500 mb-4 flex-shrink-0 mt-1">Haz clic en cualquier grupo para analizar únicamente los eventos asociados a este.</p>
              
              <div className="space-y-2 overflow-y-auto pr-2 flex-grow">
                {trazadorFrequencies.map(([name, count]) => {
                  const width = Math.max((count / trazadorFrequencies[0][1]) * 100, 5); 
                  return (
                    <button 
                      key={name}
                      onClick={() => {
                        setTrazadorFilter(name);
                        setCurrentIndex(0);
                        setIsBatchMode(false);
                        setView('analysis');
                      }}
                      className="w-full flex items-center gap-3 text-left group hover:bg-orange-50 p-2 rounded-lg transition-colors border border-transparent hover:border-orange-100"
                      title="Clic para analizar estos eventos"
                    >
                      <div className="w-20 flex-shrink-0 text-right">
                        <span className="font-bold text-slate-700 text-sm group-hover:text-orange-700">{count} casos</span>
                      </div>
                      <div className="flex-grow overflow-hidden">
                        <div className="text-sm font-medium text-slate-700 mb-1 truncate group-hover:text-orange-800">{name}</div>
                        <div className="w-full bg-slate-100 h-3 flex items-center rounded-r-md overflow-hidden">
                          <div className="bg-orange-400 h-3 rounded-r-md group-hover:bg-orange-50 transition-colors" style={{ width: `${width}%` }}></div>
                        </div>
                      </div>
                      <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-orange-500">
                        <ChevronRight size={18} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* --- EVENTOS PENDIENTES CON SELECCIÓN MÚLTIPLE --- */}
      {view === 'pending' && !isViewer && (
        <main className="flex-grow p-4 sm:p-6 max-w-5xl mx-auto w-full flex flex-col">
          <div className="mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><Clock className="text-amber-500" /> Eventos Pendientes</h2>
              <p className="text-slate-500 text-sm mt-1">Selecciona varios eventos similares para aplicarles el mismo análisis en lote.</p>
            </div>
          </div>

          {/* BARRA DE HERRAMIENTAS DE LOTE */}
          {pendingRecords.length > 0 && (
            <div className="flex flex-col sm:flex-row justify-between items-center bg-slate-100 p-3 rounded-xl mb-4 shadow-inner border border-slate-200 gap-4">
              <label className="flex items-center gap-2 cursor-pointer font-bold text-sm text-slate-700 select-none">
                <input 
                  type="checkbox"
                  checked={selectedBatchNUCS.length === pendingRecords.length && pendingRecords.length > 0}
                  onChange={handleSelectAllBatch}
                  className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                Seleccionar todos ({pendingRecords.length})
              </label>
              
              <button
                onClick={startBatchAnalysis}
                disabled={selectedBatchNUCS.length === 0}
                className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white px-5 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-sm disabled:shadow-none"
              >
                <Layers size={18} />
                Analizar en Lote ({selectedBatchNUCS.length})
              </button>
            </div>
          )}

          <div className="flex-grow overflow-y-auto space-y-4 pb-12">
            {pendingRecords.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300">
                <CheckCircle className="mx-auto text-emerald-400 mb-4" size={56} />
                <h3 className="text-xl font-bold text-slate-700 mb-2">¡Todo al día!</h3>
              </div>
            ) : (
              pendingRecords.map(record => (
                <label key={record['NUCS']} className={`flex items-start gap-4 p-4 sm:p-5 rounded-xl border shadow-sm transition-all cursor-pointer ${selectedBatchNUCS.includes(record['NUCS']) ? 'bg-indigo-50 border-indigo-300 border-l-4 border-l-indigo-600' : 'bg-white border-slate-200 hover:border-slate-300 border-l-4 border-l-amber-400'}`}>
                  
                  <div className="pt-1">
                    <input 
                      type="checkbox"
                      checked={selectedBatchNUCS.includes(record['NUCS'])}
                      onChange={() => handleToggleBatchSelect(record['NUCS'])}
                      className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                  </div>
                  
                  <div className="flex-grow">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="font-bold text-slate-800 text-lg">{record['NUCS']}</span>
                      <span className="text-sm text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-full">{record['Fecha de ocurrencia del Suceso']}</span>
                      <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md hidden sm:inline-block truncate max-w-[200px]">{record['Grupo de evento trazador']}</span>
                    </div>
                    <p className="text-sm text-slate-600 line-clamp-2 italic">"{record['Describa el Suceso de Seguridad del Paciente']}"</p>
                  </div>
                  
                  <div className="hidden sm:block">
                    <button 
                      onClick={(e) => {
                        e.preventDefault(); 
                        jumpToRecord(record['NUCS']);
                      }} 
                      className="px-6 py-2 rounded-lg font-bold text-sm bg-white border-2 border-teal-600 text-teal-700 hover:bg-teal-50 transition-colors shadow-sm whitespace-nowrap"
                    >
                      Análisis Individual
                    </button>
                  </div>
                </label>
              ))
            )}
          </div>
        </main>
      )}

      {/* --- BÚSQUEDA --- */}
      {view === 'search' && (
        <main className="flex-grow p-4 sm:p-6 max-w-5xl mx-auto w-full flex flex-col">
          <div className="mb-6 relative"><Search className="absolute left-4 top-4 text-slate-400" size={24} /><input type="text" className="w-full pl-12 pr-4 py-4 bg-white border border-slate-300 rounded-xl text-lg focus:ring-2 focus:ring-teal-500 shadow-sm" placeholder="Buscar..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div>
          <div className="flex-grow overflow-y-auto space-y-4 pb-12">
            {filteredData.map(record => {
              const isDone = isRecordAnalyzed(record['NUCS']);
              return (
                <div key={record['NUCS']} className={`bg-white rounded-xl shadow-sm border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${isDone ? 'border-emerald-200 border-l-4 border-l-emerald-500' : 'border-slate-200 border-l-4 border-l-amber-400'}`}>
                  <div className="flex-grow">
                    <div className="flex items-center gap-3 mb-2"><span className="font-bold text-slate-800 text-lg">{record['NUCS']}</span></div>
                    <div className="flex items-center gap-1.5 text-sm text-slate-600 mb-2"><User size={14} className="text-slate-400" /><span className="font-medium">{record['Nombres y apellidos del paciente']}</span></div>
                    <p className="text-sm text-slate-600 line-clamp-2 italic">"{record['Describa el Suceso de Seguridad del Paciente']}"</p>
                  </div>
                  <button onClick={() => jumpToRecord(record['NUCS'])} className={`px-6 py-2 rounded-lg font-bold text-sm text-center ${isDone ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-teal-600 text-white'} ${isViewer ? '!bg-blue-50 !text-blue-700 !border-blue-200' : ''}`}>
                    {isViewer ? 'Ver' : (isDone ? 'Ver / Editar' : 'Analizar')}
                  </button>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* --- RESUMEN --- */}
      {view === 'review' && (
        <main className="flex-grow p-4 sm:p-6 max-w-7xl mx-auto w-full">
          <div className="mb-6 flex justify-between items-center border-b border-slate-200 pb-4"><h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><List className="text-teal-600" /> Sucesos Analizados</h2></div>
          <div className="space-y-6">
            {analyzedRecords.map(record => {
              const an = analyses[record['NUCS']];
              return (
                <div key={record['NUCS']} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden border-l-4 border-l-emerald-500">
                  <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex justify-between items-center">
                    <span className="font-bold text-slate-800">{record['NUCS']}</span>
                    <button onClick={() => jumpToRecord(record['NUCS'])} className="flex items-center gap-1 text-sm text-teal-600 hover:text-teal-800 font-medium">{isViewer ? <><Eye size={16}/> Ver</> : <><Edit size={16} /> Editar</>}</button>
                  </div>
                  <div className="p-6">
                    <p className="text-xs font-bold text-slate-400 uppercase mb-1">Problema Definido</p>
                    <p className="text-sm text-slate-700 font-medium mb-4">{an.problema || 'N/A'}</p>
                    <div className="space-y-3">
                      {an.acciones_inseguras && an.acciones_inseguras.map((acc, idx) => {
                        if (!acc.descripcion && !acc.que) return null; 
                        return (
                          <div key={idx} className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-sm font-bold text-amber-800 mb-2">Acción Insegura {idx + 1}: <span className="font-normal text-slate-700">{acc.descripcion}</span></p>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-sm bg-white p-2 rounded">
                              <div><span className="block text-[10px] font-bold text-slate-400">¿QUÉ?</span>{acc.que}</div>
                              <div><span className="block text-[10px] font-bold text-slate-400">¿CÓMO?</span>{acc.como}</div>
                              <div><span className="block text-[10px] font-bold text-slate-400">¿QUIÉN?</span>{acc.quien}</div>
                              <div><span className="block text-[10px] font-bold text-slate-400">¿CUÁNDO?</span>{acc.cuando}</div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* --- ANÁLISIS PROTOCOLO DE LONDRES --- */}
      {view === 'analysis' && (isBatchMode || currentRecord) && (
        <main className="flex-grow flex flex-col p-4 sm:p-6 gap-6 max-w-7xl mx-auto w-full">
          
          {/* BANNER DE FILTRO ACTIVO */}
          {trazadorFilter && !isBatchMode && (
            <div className="w-full bg-orange-50 border border-orange-200 text-orange-900 px-5 py-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-orange-600 flex-shrink-0" />
                <span className="text-sm">
                  Filtro activo: <strong>{trazadorFilter}</strong> ({analysisList.length} eventos)
                </span>
              </div>
              <button onClick={() => { setTrazadorFilter(null); setCurrentIndex(data.findIndex(d => d['NUCS'] === currentRecord['NUCS']) || 0); }} className="text-orange-700 font-bold bg-white px-4 py-1.5 rounded-lg border border-orange-200 text-sm">Quitar filtro</button>
            </div>
          )}

          <div className="flex flex-col lg:flex-row gap-6 w-full">
            
            {/* PANEL IZQUIERDO */}
            <div className="w-full lg:w-1/3 flex flex-col gap-4">
              {isBatchMode ? (
                <div className="bg-indigo-50 rounded-xl shadow-sm border border-indigo-200 p-6 flex-grow flex flex-col max-h-[85vh]">
                  <h2 className="text-lg font-black text-indigo-900 mb-3 flex items-center gap-2">
                    <Layers size={22} className="text-indigo-600"/> Análisis en Lote
                  </h2>
                  <p className="text-sm text-indigo-800 mb-4 bg-white p-3 rounded-lg border border-indigo-100 shadow-sm leading-relaxed">
                    Estás aplicando la misma investigación a <strong className="text-indigo-600 font-black">{selectedBatchNUCS.length} eventos simultáneamente</strong>.
                  </p>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Eventos seleccionados:</p>
                  <div className="overflow-y-auto pr-2 space-y-2 flex-grow">
                    {selectedBatchNUCS.map(nucs => {
                       const rec = data.find(r => r['NUCS'] === nucs);
                       return (
                         <div key={nucs} className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                           <div className="flex justify-between items-center mb-1">
                             <span className="font-bold text-slate-800 text-sm">{nucs}</span>
                             <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{rec ? rec['Fecha de ocurrencia del Suceso'] : ''}</span>
                           </div>
                           <p className="text-xs text-slate-600 line-clamp-2 italic">"{rec ? rec['Describa el Suceso de Seguridad del Paciente'] : ''}"</p>
                         </div>
                       );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex items-center justify-between">
                    <button onClick={() => { 
                        const newIndex = Math.max(0, safeIndex - 1);
                        setCurrentIndex(newIndex); 
                        setSaveStatus(false); 
                        const nextRecord = analysisList[newIndex];
                        if (nextRecord) {
                            const loaded = analyses[nextRecord['NUCS']] || {};
                            setActiveAnalysis({ ...getEmptyAnalysis(), ...loaded, acciones_inseguras: loaded.acciones_inseguras || getEmptyAnalysis().acciones_inseguras });
                        }
                    }} disabled={safeIndex === 0} className="p-2 text-slate-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg disabled:opacity-30"><ChevronLeft size={24} /></button>
                    <div className="text-center"><span className="text-sm font-bold text-slate-700">Evento {safeIndex + 1}</span><span className="text-sm text-slate-400"> / {analysisList.length}</span></div>
                    <button onClick={() => { 
                        const newIndex = Math.min(analysisList.length - 1, safeIndex + 1);
                        setCurrentIndex(newIndex); 
                        setSaveStatus(false); 
                        const nextRecord = analysisList[newIndex];
                        if (nextRecord) {
                            const loaded = analyses[nextRecord['NUCS']] || {};
                            setActiveAnalysis({ ...getEmptyAnalysis(), ...loaded, acciones_inseguras: loaded.acciones_inseguras || getEmptyAnalysis().acciones_inseguras });
                        }
                    }} disabled={safeIndex === analysisList.length - 1} className="p-2 text-slate-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg disabled:opacity-30"><ChevronRight size={24} /></button>
                  </div>
                  <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex-grow">
                    <h2 className="text-lg font-bold text-slate-800 mb-6">Contexto del Evento</h2>
                    <div className="space-y-5">
                      <div><p className="text-xs font-semibold text-slate-400 uppercase mb-1">Descripción</p><div className="bg-slate-50 p-4 rounded-lg border border-slate-100 text-sm text-slate-700">{currentRecord['Describa el Suceso de Seguridad del Paciente']}</div></div>
                      <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-lg"><p className="text-xs font-semibold text-blue-400 uppercase mb-2">Paciente</p><p className="text-sm font-bold text-slate-800">{currentRecord['Nombres y apellidos del paciente']}</p></div>
                      <div className="grid grid-cols-2 gap-4">
                        <div><p className="text-xs font-semibold text-slate-400 uppercase">NUCS</p><p className="text-sm font-medium">{currentRecord['NUCS']}</p></div>
                        <div><p className="text-xs font-semibold text-slate-400 uppercase">Clasificación</p><p className="text-sm font-medium">{currentRecord['Clasificación final']}</p></div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* PANEL DERECHO */}
            <div className={`w-full lg:w-2/3 bg-white rounded-xl shadow-sm border overflow-hidden flex flex-col relative ${isBatchMode ? 'border-indigo-300 shadow-indigo-100/50' : 'border-slate-200'}`}>
              
              {/* Overlay de Carga IA */}
              {isAnalyzingAI && (
                <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-20 flex flex-col items-center justify-center rounded-xl">
                  <div className="bg-white p-6 rounded-2xl shadow-xl flex flex-col items-center border border-purple-100">
                    <Wand2 size={40} className="text-purple-500 mb-4 animate-pulse" />
                    <h3 className="text-lg font-bold text-slate-800">Sinergia IA Analizando...</h3>
                    <p className="text-sm text-slate-500 mt-2 text-center max-w-xs">Evaluando el contexto clínico y estructurando el Protocolo de Londres.</p>
                  </div>
                </div>
              )}

              <div className={`border-b px-6 py-4 flex justify-between items-center flex-wrap gap-3 ${isBatchMode ? 'bg-indigo-600 border-indigo-700' : (isViewer ? 'bg-blue-50 border-blue-100' : 'bg-teal-50 border-teal-100')}`}>
                <h2 className={`text-lg font-bold flex items-center gap-2 ${isBatchMode ? 'text-white' : (isViewer ? 'text-blue-900' : 'text-teal-900')}`}>
                  {isBatchMode ? <Layers size={18} /> : (isViewer ? <Eye size={18}/> : null)} 
                  Protocolo de Londres {isBatchMode && '(Guardado Múltiple)'} {isViewer && '(Lectura)'}
                </h2>
                
                <div className="flex items-center gap-2">
                  {!isViewer && (
                    <button 
                      onClick={handleAnalyzeWithAI} 
                      disabled={isAnalyzingAI}
                      className={`text-xs font-bold px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 shadow-sm hover:shadow active:scale-95 ${isBatchMode ? 'bg-white/20 text-white hover:bg-white/30 border border-white/30' : 'bg-purple-100 text-purple-700 hover:bg-purple-200 border border-purple-200'}`}
                      title="Proponer borrador utilizando Inteligencia Artificial"
                    >
                      {isAnalyzingAI ? <RefreshCw size={14} className="animate-spin" /> : <Wand2 size={14} />}
                      SUGERIR ANÁLISIS
                    </button>
                  )}
                  {!isBatchMode && role === ROLES.ADMIN && (
                    <button onClick={clearCurrentAnalysis} className="text-xs text-red-500 hover:bg-red-50 px-3 py-1.5 rounded-md transition-colors flex items-center gap-1 border border-transparent hover:border-red-100"><Trash2 size={14} /> Limpiar nube</button>
                  )}
                </div>
              </div>

              <div className="p-6 overflow-y-auto flex-grow bg-slate-50/50">
                <div className="mb-6 bg-white p-5 rounded-xl shadow-sm border border-slate-200">
                  <label className="block text-sm font-bold text-slate-800 mb-2">Definición del Problema / Falla Activa:</label>
                  <textarea disabled={isViewer} className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 text-sm disabled:bg-slate-50" rows="2" value={activeAnalysis.problema} onChange={(e) => { setActiveAnalysis({...activeAnalysis, problema: e.target.value}); setSaveStatus(false); }} />
                </div>

                <div className="mb-8">
                  <h3 className="text-base font-bold text-slate-800 mb-4 border-b border-slate-200 pb-2">Factores Contributivos</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {LONDON_FACTORS.map((factor) => (
                      <div key={factor.key} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                        <label className="flex items-center gap-2 text-sm font-bold text-teal-800 mb-1"><factor.icon size={16} className="text-teal-600"/> {factor.label}</label>
                        <textarea disabled={isViewer} className={`w-full p-3 border rounded-lg text-sm mt-2 resize-none ${activeAnalysis[factor.key] ? (isViewer ? 'bg-slate-50' : 'bg-teal-50/30 border-teal-300') : 'bg-slate-50 border-slate-200'}`} rows="3" value={activeAnalysis[factor.key]} onChange={(e) => { setActiveAnalysis({...activeAnalysis, [factor.key]: e.target.value}); setSaveStatus(false); }} />
                      </div>
                    ))}
                  </div>
                </div>

                <h3 className="text-base font-bold text-slate-800 mb-4 border-b border-slate-200 pb-2">Acciones Inseguras y Plan de Acción</h3>
                <div className="space-y-6 mb-8">
                  {[0, 1, 2].map(index => {
                    const accion = (activeAnalysis.acciones_inseguras && activeAnalysis.acciones_inseguras[index]) || { descripcion: '', que: '', como: '', quien: '', cuando: '' };
                    return (
                      <div key={index} className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                        <div className="bg-amber-50 p-4 border-b border-amber-200">
                          <label className="block text-sm font-bold text-amber-900 mb-2">Acción Insegura {index + 1}</label>
                          <textarea disabled={isViewer} className="w-full p-3 border border-amber-300 rounded-lg text-sm bg-white shadow-sm disabled:bg-slate-50" rows="2" value={accion.descripcion} onChange={(e) => updateAccionInsegura(index, 'descripcion', e.target.value)} />
                        </div>
                        <div className="bg-emerald-50/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div><label className="block text-xs font-bold text-slate-700 mb-1">¿QUÉ?</label><textarea disabled={isViewer} className="w-full p-2 border rounded text-sm disabled:bg-slate-50" rows="2" value={accion.que} onChange={(e) => updateAccionInsegura(index, 'que', e.target.value)} /></div>
                          <div><label className="block text-xs font-bold text-slate-700 mb-1">¿CÓMO?</label><textarea disabled={isViewer} className="w-full p-2 border rounded text-sm disabled:bg-slate-50" rows="2" value={accion.como} onChange={(e) => updateAccionInsegura(index, 'como', e.target.value)} /></div>
                          <div><label className="block text-xs font-bold text-slate-700 mb-1">¿QUIÉN?</label><input disabled={isViewer} type="text" className="w-full p-2 border rounded text-sm disabled:bg-slate-50" value={accion.quien} onChange={(e) => updateAccionInsegura(index, 'quien', e.target.value)} /></div>
                          <div><label className="block text-xs font-bold text-slate-700 mb-1">¿CUÁNDO?</label><input disabled={isViewer} type="date" className="w-full p-2 border rounded text-sm disabled:bg-slate-50" value={accion.cuando} onChange={(e) => updateAccionInsegura(index, 'cuando', e.target.value)} /></div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {!isViewer && (
                  <div className="mt-8 flex flex-col sm:flex-row justify-between items-center gap-4 border-t pt-6">
                    <div className="flex items-center gap-4 w-full sm:w-auto">
                        <button 
                          onClick={handleClearForm} 
                          className="text-sm font-bold text-slate-500 hover:text-red-600 transition-colors flex items-center gap-1.5"
                          title="Borrar el contenido de las cajas de texto de esta pantalla"
                        >
                          <Trash2 size={16} /> Limpiar Formulario
                        </button>
                        {saveStatus && <span className="text-emerald-600 font-bold flex items-center gap-1.5 text-sm animate-pulse"><Cloud size={18} /> {isBatchMode ? 'Lote guardado!' : 'Guardado'}</span>}
                    </div>

                    <div className="flex gap-3 w-full sm:w-auto justify-end">
                      <button onClick={() => { setView('pending'); setIsBatchMode(false); setSelectedBatchNUCS([]); }} className="bg-slate-200 hover:bg-slate-300 text-slate-700 px-6 py-3 rounded-lg font-bold transition-colors">
                        Cancelar
                      </button>

                      <button onClick={handleSave} className={`flex items-center gap-2 text-white px-8 py-3 rounded-lg font-bold shadow-md transition-colors ${isBatchMode ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-teal-600 hover:bg-teal-700'}`}>
                        <Cloud size={20} />
                        {isBatchMode ? `APLICAR A ${selectedBatchNUCS.length} EVENTOS` : 'GUARDAR EN NUBE'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* --- MODAL DE EXPORTACIÓN --- */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-slate-800 p-5 flex justify-between items-center">
              <h3 className="text-white font-bold flex items-center gap-2 text-lg">
                {exportView === 'menu' ? <><Download size={20} /> Exportar</> : <><CheckSquare size={20} /> Seleccionar</>}
              </h3>
              <button onClick={() => setShowExportModal(false)} className="text-slate-400 hover:text-white bg-slate-700/50 p-1.5 rounded-lg"><X size={20} /></button>
            </div>
            
            {exportView === 'menu' ? (
              <div className="p-6 space-y-4 overflow-y-auto">
                <button onClick={exportEventoActual} className="w-full text-left p-4 rounded-xl border-2 hover:border-teal-500 hover:bg-teal-50 transition-all flex gap-4">
                  <div className="bg-teal-100 text-teal-600 p-3 rounded-lg"><FileText size={24} /></div>
                  <div><p className="font-bold text-slate-800">Evento actual (Individual)</p><p className="text-xs text-slate-500">Reporte detallado del evento en pantalla.</p></div>
                </button>

                {!isViewer && (
                  <button onClick={() => setExportView('select')} className="w-full text-left p-4 rounded-xl border-2 hover:border-indigo-500 hover:bg-indigo-50 transition-all flex gap-4">
                    <div className="bg-indigo-100 text-indigo-600 p-3 rounded-lg"><CheckSquare size={24} /></div>
                    <div><p className="font-bold text-slate-800">Seleccionar eventos</p><p className="text-xs text-slate-500">Elige manualmente cuáles exportar.</p></div>
                  </button>
                )}

                <button onClick={exportTotalPorMes} className="w-full text-left p-4 rounded-xl border-2 hover:border-amber-500 hover:bg-amber-50 transition-all flex gap-4">
                  <div className="bg-amber-100 text-amber-600 p-3 rounded-lg"><BarChart3 size={24} /></div>
                  <div><p className="font-bold text-slate-800">Consolidado mensual</p><p className="text-xs text-slate-500">Tabla estadística por mes.</p></div>
                </button>

                {role === ROLES.ADMIN && (
                  <button onClick={exportTodosLosEventos} className="w-full text-left p-4 rounded-xl border-2 hover:border-blue-500 hover:bg-blue-50 transition-all flex gap-4">
                    <div className="bg-blue-100 text-blue-600 p-3 rounded-lg"><List size={24} /></div>
                    <div><p className="font-bold text-slate-800">Base de datos completa</p><p className="text-xs text-slate-500">Toda la matriz con los análisis.</p></div>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col flex-grow overflow-hidden h-[60vh] max-h-[500px]">
                <div className="p-4 border-b flex justify-between items-center bg-slate-50">
                  <button onClick={() => setExportView('menu')} className="flex items-center gap-2 text-slate-600 text-sm bg-white px-3 py-1.5 rounded-lg border shadow-sm"><ArrowLeft size={16} /> Volver</button>
                  <button onClick={() => setSelectedExportNUCS(selectedExportNUCS.length === analyzedRecords.length ? [] : analyzedRecords.map(r => r['NUCS']))} className="text-sm text-teal-600 font-bold">
                    {selectedExportNUCS.length === analyzedRecords.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                </div>
                <div className="overflow-y-auto p-4 space-y-2 bg-slate-50/50">
                  {analyzedRecords.map(record => (
                    <label key={record['NUCS']} className={`flex items-start gap-3 p-3 border rounded-xl cursor-pointer ${selectedExportNUCS.includes(record['NUCS']) ? 'bg-teal-50 border-teal-300' : 'bg-white'}`}>
                      <input type="checkbox" className="mt-1 w-4 h-4 cursor-pointer" checked={selectedExportNUCS.includes(record['NUCS'])} onChange={() => handleToggleSelectExport(record['NUCS'])} />
                      <div>
                        <p className="font-bold text-sm">{record['NUCS']}</p>
                        <p className="text-xs text-slate-500 line-clamp-1">"{record['Describa el Suceso de Seguridad del Paciente']}"</p>
                      </div>
                    </label>
                  ))}
                </div>
                <div className="p-4 border-t bg-white flex justify-between items-center">
                  <p className="text-sm font-medium"><span className="font-bold">{selectedExportNUCS.length}</span> seleccionados</p>
                  <button onClick={exportSeleccionados} disabled={selectedExportNUCS.length === 0} className="px-6 py-2.5 rounded-lg font-bold text-white bg-teal-600 disabled:opacity-50">Exportar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}