import React, { useEffect, useRef, useState } from "react";
import SpeechRecognition, {
  useSpeechRecognition,
} from "react-speech-recognition";
import "./ChatApp.css";

interface Message {
  id: string;
  type: "user" | "ai";
  text: string;
  timestamp: Date;
  isPlaying?: boolean;
  isTyping?: boolean;
}

const BACKEND_URL = "http://localhost:3000";

const ChatApp: React.FC = () => {
  const {
    transcript,
    listening,
    browserSupportsSpeechRecognition,
    resetTranscript,
  } = useSpeechRecognition();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      type: "ai",
      text: "👋 Hello! I'm your AI assistant. You can type a message or use the microphone button to speak. How can I help you today?",
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState("");
  const [backendConnected, setBackendConnected] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const synth = useRef(window.speechSynthesis);
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Check backend connection on component mount
  useEffect(() => {
    const checkBackendConnection = async () => {
      setCheckingConnection(true);
      try {
        const response = await fetch(`${BACKEND_URL}/health`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });
        
        if (response.ok) {
          setBackendConnected(true);
          console.log("✅ Backend connected successfully");
        } else {
          setBackendConnected(false);
          console.error("❌ Backend returned non-200 status:", response.status);
        }
      } catch (err) {
        setBackendConnected(false);
        console.error("❌ Backend connection failed:", err);
      } finally {
        setCheckingConnection(false);
      }
    };

    checkBackendConnection();
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const startListening = async () => {
    resetTranscript();
    setInputValue("");
    setError("");

    try {
      // Request microphone permission explicitly
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      SpeechRecognition.startListening({
        continuous: true,
        interimResults: true,
        language: "en-US",
      });
      resetSilenceTimer();
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Unknown error";
      console.error("❌ Microphone error:", errorMsg);
      
      if (errorMsg.includes("NotAllowedError") || errorMsg.includes("Permission")) {
        setError("🔒 Microphone permission denied. Please allow microphone access in your browser settings.");
      } else if (errorMsg.includes("NotFoundError")) {
        setError("❌ No microphone found on this device.");
      } else {
        setError(`❌ Microphone error: ${errorMsg}`);
      }
    }
  };

  const stopListening = () => {
    SpeechRecognition.stopListening();
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
  };

  const resetSilenceTimer = () => {
    if (silenceTimer.current) clearTimeout(silenceTimer.current);
    silenceTimer.current = setTimeout(() => {
      console.log("⏹ Stopped due to 10s silence");
      SpeechRecognition.stopListening();
    }, 10000);
  };

  const speakText = (text: string) => {
    synth.current.cancel();
    setIsSpeaking(false);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;

    utterance.onstart = () => {
      setIsSpeaking(true);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
    };

    synth.current.speak(utterance);
  };

  const typeMessage = (messageId: string, fullText: string) => {
    const words = fullText.split(" ");
    let currentIndex = 0;

    const typeNextWord = () => {
      if (currentIndex <= words.length) {
        const displayText = words.slice(0, currentIndex).join(" ");
        
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === messageId
              ? { ...msg, text: displayText, isTyping: currentIndex < words.length }
              : msg
          )
        );

        if (currentIndex < words.length) {
          currentIndex++;
          typingTimer.current = setTimeout(typeNextWord, 400); // 100ms between words
        }
      }
    };

    typeNextWord();
  };

  const sendMessage = async (message: string) => {
    if (!message.trim()) return;

    if (!backendConnected) {
      setError("⚠️ Backend server is not connected. Please check if the backend is running on port 3000.");
      console.error("Backend not connected - cannot send message");
      return;
    }

    // Add user message
    const userMessage: Message = {
      id: Date.now().toString(),
      type: "user",
      text: message,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setLoading(true);
    setError("");

    try {
      console.log("📤 Sending message to backend:", message);
      const response = await fetch(`${BACKEND_URL}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const aiMessage = data.message  || "Sorry, I couldn't understand that.";

      console.log("📥 Received response from backend:", aiMessage);

      const messageId = Date.now().toString();
      const aiMessageObj: Message = {
        id: messageId,
        type: "ai",
        text: "",
        timestamp: new Date(),
        isTyping: true,
      };

      setMessages((prev) => [...prev, aiMessageObj]);
      setLoading(false);

      // Start typing animation and speak simultaneously
      typeMessage(messageId, aiMessage);
      speakText(aiMessage);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Failed to get response";
      setError(`❌ Error: ${errorMsg}`);
      console.error("❌ Backend error:", err);
      setLoading(false);
    }
  };

  const handleSendClick = () => {
    sendMessage(inputValue);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendClick();
    }
  };

  useEffect(() => {
    if (transcript && listening) {
      resetSilenceTimer();
    }
  }, [transcript, listening]);

  useEffect(() => {
    if (transcript && !listening) {
      setInputValue(transcript);
      sendMessage(transcript);
      resetTranscript(); // Clear transcript after sending
    }
  }, [listening]);

  useEffect(() => {
    return () => {
      if (silenceTimer.current) clearTimeout(silenceTimer.current);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      synth.current.cancel();
    };
  }, []);

  if (!browserSupportsSpeechRecognition) {
    return (
      <div className="chat-container">
        <div className="chat-error">
          <p>❌ Your browser doesn't support speech recognition.</p>
          <p>Please use Chrome, Edge, or Safari for full functionality.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-container">
      {/* Header */}
      <div className="chat-header">
        <div className="header-content">
          <div className="header-top">
            <h1>💬 AI Chat Assistant</h1>
            <div className={`connection-status ${backendConnected ? "connected" : "disconnected"}`}>
              <span className={`status-dot ${backendConnected ? "connected" : ""}`}></span>
              <span className="status-label">
                {checkingConnection ? "Checking..." : backendConnected ? "Connected" : "Not Connected"}
              </span>
            </div>
          </div>
          <p>Talk or type your message</p>
        </div>
      </div>

      {/* Connection Error Banner */}
      {!backendConnected && !checkingConnection && (
        <div className="connection-error-banner">
          <span className="error-icon">⚠️</span>
          <span className="error-message">Backend server is not running. Start the backend with: <code>npm start</code></span>
        </div>
      )}

      {/* Messages Area */}
      <div className="chat-messages">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`message-wrapper ${msg.type}`}
          >
            <div className={`message ${msg.type}`}>
              <span className={`message-icon ${msg.type}`}>
                {msg.type === "user" ? "👤" : "🤖"}
              </span>
              <p className="message-text">{msg.text}{msg.isTyping && <span className="typing-cursor">|</span>}</p>
              {msg.isPlaying && (
                <span className="speaking-indicator">🔊 Speaking...</span>
              )}
            </div>
            <span className="message-time">
              {msg.timestamp.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </div>
        ))}

        {loading && (
          <div className="message-wrapper ai">
            <div className="message ai loading">
              <span className="message-icon ai">🤖</span>
              <div className="loading-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="message-wrapper ai">
            <div className="message ai error">
              <span className="message-icon ai">⚠️</span>
              <p className="message-text">Error: {error}</p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Status Indicator */}
      {listening && (
        <div className="listening-status">
          <span className="listening-dot"></span>
          <span className="listening-text">Listening... {transcript}</span>
        </div>
      )}

      {/* Input Area */}
      <div className="chat-input-area">
        <div className="input-wrapper">
          <textarea
            className="input-field"
            placeholder="Type your message or click the microphone..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={handleKeyPress}
            rows={1}
          />

          <div className="input-actions">
            <button
              className={`btn-microphone ${listening ? "active" : ""}`}
              onClick={listening ? stopListening : startListening}
              title={listening ? "Stop recording" : "Start recording"}
              disabled={loading}
            >
              {listening ? "🛑" : "🎤"}
            </button>

            <button
              className="btn-send"
              onClick={handleSendClick}
              disabled={!inputValue.trim() || loading}
              title="Send message"
            >
              {loading ? "⏳" : "📤"}
            </button>
          </div>
        </div>

        {isSpeaking && (
          <div className="speaking-indicator-bar">
            <span className="play-icon">▶️</span>
            <span className="play-text">AI is speaking...</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatApp;
