import React, { useEffect, useRef, useState } from "react";
import SpeechRecognition, {
  useSpeechRecognition,
} from "react-speech-recognition";

const SpeechToText: React.FC = () => {
  const {
    transcript,
    listening,
    browserSupportsSpeechRecognition,
  } = useSpeechRecognition();

  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [aiResponse, setAiResponse] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const synth = useRef(window.speechSynthesis);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  if (!browserSupportsSpeechRecognition) {
    return <span>Browser doesn't support speech recognition.</span>;
  }

  const startListening = () => {
    SpeechRecognition.startListening({
      continuous: true,
      language: "en-US",
    });
    resetSilenceTimer();
  };

  const stopListening = () => {
    SpeechRecognition.stopListening();
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
  };

  const speakText = (text: string) => {
    // Cancel any ongoing speech
    synth.current.cancel();
    setIsSpeaking(false);
    setAiResponse("");

    utteranceRef.current = new SpeechSynthesisUtterance(text);
    utteranceRef.current.rate = 1;
    utteranceRef.current.pitch = 1;
    utteranceRef.current.volume = 1;

    const words = text.split(" ");
    let wordIndex = 0;

    // Show text word by word as speech progresses
    utteranceRef.current.onstart = () => {
      setIsSpeaking(true);
      wordIndex = 0;
      
      // Reveal words one by one (approximately 200ms per word at rate 1)
      const wordInterval = setInterval(() => {
        if (wordIndex < words.length) {
          const revealedText = words.slice(0, wordIndex + 1).join(" ");
          setAiResponse(revealedText);
          wordIndex++;
        }
      }, 300);

      // Store interval ID to clear it later
      utteranceRef.current!.onend = () => {
        clearInterval(wordInterval);
        setIsSpeaking(false);
        // Show complete text at the end
        setAiResponse(text);
      };
    };

    synth.current.speak(utteranceRef.current);
  };

  const sendToBackend = async (message: string) => {
    if (!message.trim()) return;

    setLoading(true);
    setError("");
    setAiResponse("");

    try {
      const response = await fetch("http://localhost:3000/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      const data = await response.json();
      const aiMessage = data.message || data.response || "";
      
      speakText(aiMessage);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get response");
      console.error("Backend error:", err);
      setLoading(false);
    }
  };

  const resetSilenceTimer = () => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);

    silenceTimer.current = setTimeout(() => {
      console.log("⏹ Stopped due to 5s silence");
      SpeechRecognition.stopListening();
    }, 10000);
  };

  useEffect(() => {
    if (transcript && listening) {
      resetSilenceTimer();
    }
  }, [transcript]);

  useEffect(() => {
    if (transcript && !listening) {
      sendToBackend(transcript);
    }
  }, [listening]);

  useEffect(() => {
    return () => {
      if (silenceTimer.current) clearTimeout(silenceTimer.current);
      synth.current.cancel();
    };
  }, []);

  return (
    <div style={{ padding: "20px" }}>
      <h2>🎤 Speech to Text (Auto stop after 10s silence)</h2>

      <p>Status: {listening ? "Listening..." : "Stopped"}</p>

      <button onClick={startListening}>Start</button>
      <button onClick={stopListening}>Stop</button>

      <div
        style={{
          marginTop: "20px",
          padding: "15px",
          border: "1px solid #ccc",
          borderRadius: "8px",
        }}
      >
        <h3>Your Message:</h3>
        <p>{transcript || "Start speaking..."}</p>
      </div>

      {loading && <p style={{ marginTop: "10px", color: "blue" }}>⏳ Streaming response...</p>}
      {error && <p style={{ marginTop: "10px", color: "red" }}>❌ Error: {error}</p>}

      {aiResponse && (
        <div
          style={{
            marginTop: "20px",
            padding: "15px",
            border: isSpeaking ? "2px solid #2196F3" : "1px solid #4caf50",
            borderRadius: "8px",
            backgroundColor: isSpeaking ? "#e3f2fd" : "#f1f8f4",
          }}
        >
          <h3>🎙️ AI Response {isSpeaking && "🔊 Speaking..."}:</h3>
          <p>{aiResponse}</p>
        </div>
      )}
    </div>
  );
};

export default SpeechToText;