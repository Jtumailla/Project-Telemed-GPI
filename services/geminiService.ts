import { GoogleGenAI } from "@google/genai";

// Safe access to process.env for browser environments
const getApiKey = () => {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
      return process.env.API_KEY;
    }
  } catch (e) {
    // Ignore error if process is not defined
  }
  return '';
};

const apiKey = getApiKey();
const ai = new GoogleGenAI({ apiKey });

// Helper to summarize symptoms for the doctor
export const analyzeSymptoms = async (symptoms: string): Promise<string> => {
  if (!apiKey) return "Análisis de IA no disponible (Falta API Key).";
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Actúa como un asistente médico profesional. Analiza brevemente estos síntomas descritos por un paciente en Ecuador y proporciona un resumen clínico conciso y 3 posibles pre-diagnósticos para que el médico los revise. Síntomas: "${symptoms}"`,
    });
    return response.text || "No se pudo generar el análisis.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Error al analizar síntomas.";
  }
};

// Helper to check for generic drug info (Simulated Pharmacy Assistance)
export const checkDrugInfo = async (medication: string): Promise<string> => {
  if (!apiKey) return "Información no disponible.";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Proporciona una descripción muy breve (máximo 20 palabras) sobre el uso común del medicamento "${medication}" y una advertencia común.`,
    });
    return response.text || "";
  } catch (error) {
    return "";
  }
};

// --- NEW: General Support Chatbot ---
export const chatWithSupport = async (userMessage: string, systemContext: string): Promise<string> => {
  if (!apiKey) return "Lo siento, mi servicio de IA no está conectado actualmente.";

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: `Eres "Teo", el asistente virtual de TELEMED, una plataforma de telemedicina exclusiva para el Sur de Quito.
        
        CONTEXTO DE LA APP:
        ${systemContext}
        
        TU PERSONALIDAD:
        - Eres amable, profesional y hablas español de Ecuador.
        - Tus respuestas deben ser breves y directas.
        - Si te preguntan por horarios de doctores, usa la lista provista.
        - Si preguntan precios: General $25, Especialidad $35.
        - Si preguntan cómo pagar: Solo transferencias directas (mismo banco a mismo banco).
        - Si preguntan disponibilidad, revisa la lista de doctores y sus horarios asignados.
        `
      },
      contents: userMessage,
    });
    return response.text || "Lo siento, no entendí tu pregunta.";
  } catch (error) {
    console.error("Chatbot Error:", error);
    return "Tuve un problema de conexión. Intenta de nuevo.";
  }
};