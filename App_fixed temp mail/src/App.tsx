import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Mail,
  Copy,
  RefreshCw,
  Clock,
  Sun,
  Moon,
  Trash2,
  Inbox,
  AlertCircle,
  Check,
  MailOpen,
  X,
  Eye,
} from 'lucide-react';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface TempEmail {
  id: string;
  email_address: string;
  created_at: string;
  expires_at: string;
}

interface Message {
  id: string;
  temp_email_id: string;
  sender: string;
  subject: string;
  body: string;
  received_at: string;
  html?: string[];
}

function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('darkMode') === 'true' ||
        (!localStorage.getItem('darkMode') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return false;
  });
  const [tempEmail, setTempEmail] = useState<TempEmail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [isExpired, setIsExpired] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [loadingMessage, setLoadingMessage] = useState(false);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('darkMode', String(darkMode));
  }, [darkMode]);

  const generateEmail = async () => {
    setIsLoading(true);
    setIsExpired(false);
    setMessages([]);
    setSelectedMessage(null);

    try {
      const response = await fetch(`${supabaseUrl}/functions/v1/temp-mail/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate email');
      }

      setTempEmail(data);

      const expiresAt = new Date(data.expires_at).getTime();
      const now = Date.now();
      setTimeLeft(Math.max(0, Math.floor((expiresAt - now) / 1000)));
    } catch (error) {
      console.error('Error generating email:', error);
      alert(error instanceof Error ? error.message : 'Failed to generate email');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchInbox = useCallback(async () => {
    if (!tempEmail || isExpired) return;

    try {
      const response = await fetch(
        `${supabaseUrl}/functions/v1/temp-mail/inbox/${tempEmail.email_address}`,
        {
          headers: {
            apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          },
        }
      );

      const data = await response.json();

      if (response.status === 410 || data.expired) {
        setIsExpired(true);
        setTempEmail(null);
        setMessages([]);
        return;
      }

      if (data.messages) {
        setMessages(data.messages);
      }
    } catch (error) {
      console.error('Error fetching inbox:', error);
    }
  }, [tempEmail, isExpired]);

  const fetchFullMessage = async (messageId: string) => {
    if (!tempEmail) return;
    setLoadingMessage(true);

    try {
      const response = await fetch(
        `${supabaseUrl}/functions/v1/temp-mail/message/${tempEmail.email_address}/${messageId}`,
        {
          headers: {
            apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          },
        }
      );

      const data = await response.json();

      if (response.ok) {
        setSelectedMessage(data);
      }
    } catch (error) {
      console.error('Error fetching message:', error);
    } finally {
      setLoadingMessage(false);
    }
  };

  const copyEmail = () => {
    if (tempEmail) {
      navigator.clipboard.writeText(tempEmail.email_address);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const expireEmail = async () => {
    if (!tempEmail) return;

    try {
      await fetch(`${supabaseUrl}/functions/v1/temp-mail/expire/${tempEmail.email_address}`, {
        method: 'DELETE',
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });
    } catch (error) {
      console.error('Error expiring email:', error);
    }

    setTempEmail(null);
    setMessages([]);
    setIsExpired(true);
    setSelectedMessage(null);
  };

  useEffect(() => {
    if (!tempEmail) return;

    fetchInbox();
    const interval = setInterval(fetchInbox, 5000);
    return () => clearInterval(interval);
  }, [tempEmail, fetchInbox]);

  useEffect(() => {
    if (!tempEmail || isExpired) return;

    const interval = setInterval(() => {
      const expiresAt = new Date(tempEmail.expires_at).getTime();
      const now = Date.now();
      const remaining = Math.floor((expiresAt - now) / 1000);

      if (remaining <= 0) {
        setIsExpired(true);
        setTempEmail(null);
        setMessages([]);
        setTimeLeft(0);
      } else {
        setTimeLeft(remaining);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [tempEmail, isExpired]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className={`min-h-screen transition-colors duration-300 ${darkMode ? 'dark bg-gray-950' : 'bg-gradient-to-br from-slate-50 to-blue-50'}`}>
      <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${darkMode ? 'bg-blue-500/20' : 'bg-blue-100'}`}>
              <Mail className={`w-6 h-6 ${darkMode ? 'text-blue-400' : 'text-blue-600'}`} />
            </div>
            <div>
              <h1 className={`text-xl sm:text-2xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                TempMail
              </h1>
              <p className={`text-xs sm:text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                Real disposable email powered by mail.tm
              </p>
            </div>
          </div>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              darkMode
                ? 'bg-gray-800 hover:bg-gray-700 text-yellow-400'
                : 'bg-white hover:bg-gray-100 text-gray-600 shadow-sm'
            }`}
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>

        {/* Main Card */}
        <div
          className={`rounded-2xl shadow-xl overflow-hidden transition-all duration-300 ${
            darkMode ? 'bg-gray-900 border border-gray-800' : 'bg-white'
          }`}
        >
          {/* Email Generation Section */}
          <div className={`p-6 sm:p-8 ${darkMode ? 'border-b border-gray-800' : 'border-b border-gray-100'}`}>
            {!tempEmail && !isExpired && (
              <div className="text-center py-8">
                <div
                  className={`w-20 h-20 mx-auto rounded-2xl flex items-center justify-center mb-6 ${
                    darkMode ? 'bg-gradient-to-br from-blue-500/20 to-cyan-500/20' : 'bg-gradient-to-br from-blue-100 to-cyan-100'
                  }`}
                >
                  <Inbox className={`w-10 h-10 ${darkMode ? 'text-blue-400' : 'text-blue-600'}`} />
                </div>
                <h2 className={`text-xl font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  Get a Temporary Email
                </h2>
                <p className={`mb-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  Generate a real disposable email that receives actual emails
                </p>
                <button
                  onClick={generateEmail}
                  disabled={isLoading}
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all duration-200 ${
                    darkMode
                      ? 'bg-blue-600 hover:bg-blue-500 text-white disabled:bg-blue-600/50'
                      : 'bg-blue-600 hover:bg-blue-700 text-white disabled:bg-blue-400'
                  } ${isLoading ? 'animate-pulse' : 'hover:scale-105'}`}
                >
                  {isLoading ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <Mail className="w-5 h-5" />
                  )}
                  {isLoading ? 'Generating...' : 'Generate Email'}
                </button>
              </div>
            )}

            {tempEmail && (
              <div className="animate-fadeIn">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${
                        timeLeft < 60
                          ? darkMode ? 'bg-red-500/20' : 'bg-red-100'
                          : darkMode ? 'bg-green-500/20' : 'bg-green-100'
                      }`}
                    >
                      <Clock
                        className={`w-5 h-5 ${
                          timeLeft < 60
                            ? 'text-red-500 animate-pulse-soft'
                            : darkMode ? 'text-green-400' : 'text-green-600'
                        }`}
                      />
                    </div>
                    <div>
                      <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                        Time remaining
                      </p>
                      <p
                        className={`text-2xl font-mono font-bold ${
                          timeLeft < 60
                            ? 'text-red-500'
                            : darkMode
                            ? 'text-white'
                            : 'text-gray-900'
                        }`}
                      >
                        {formatTime(timeLeft)}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={generateEmail}
                    disabled={isLoading}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      darkMode
                        ? 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                        : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                    }`}
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                    New Email
                  </button>
                </div>

                <div
                  className={`flex items-center justify-between p-4 rounded-xl ${
                    darkMode ? 'bg-gray-800' : 'bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <MailOpen className={`w-5 h-5 flex-shrink-0 ${darkMode ? 'text-blue-400' : 'text-blue-600'}`} />
                    <span
                      className={`font-mono text-lg truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}
                    >
                      {tempEmail.email_address}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 ml-2">
                    <button
                      onClick={copyEmail}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        copied
                          ? 'bg-green-500 text-white'
                          : darkMode
                          ? 'bg-blue-600 hover:bg-blue-500 text-white'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          Copy
                        </>
                      )}
                    </button>

                    <button
                      onClick={expireEmail}
                      className={`p-2 rounded-lg transition-all ${
                        darkMode
                          ? 'bg-red-500/20 hover:bg-red-500/30 text-red-400'
                          : 'bg-red-100 hover:bg-red-200 text-red-600'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className={`text-xs mt-3 text-center ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                  Send an email to this address - it will appear below within seconds
                </p>
              </div>
            )}

            {isExpired && (
              <div className="text-center py-8 animate-fadeIn">
                <div
                  className={`w-20 h-20 mx-auto rounded-2xl flex items-center justify-center mb-6 ${
                    darkMode ? 'bg-red-500/20' : 'bg-red-100'
                  }`}
                >
                  <AlertCircle className={`w-10 h-10 ${darkMode ? 'text-red-400' : 'text-red-600'}`} />
                </div>
                <h2 className={`text-xl font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                  Inbox Expired
                </h2>
                <p className={`mb-6 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                  Your temporary email has expired and all messages have been deleted
                </p>
                <button
                  onClick={() => {
                    setIsExpired(false);
                    generateEmail();
                  }}
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all ${
                    darkMode
                      ? 'bg-blue-600 hover:bg-blue-500 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  <RefreshCw className="w-5 h-5" />
                  Generate New Email
                </button>
              </div>
            )}
          </div>

          {/* Inbox Section */}
          {tempEmail && !isExpired && (
            <div className="p-6 sm:p-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <Inbox className={`w-5 h-5 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`} />
                  <h3 className={`text-lg font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                    Inbox
                  </h3>
                  {messages.length > 0 && (
                    <span
                      className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                        darkMode ? 'bg-blue-500/20 text-blue-400' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {messages.length}
                    </span>
                  )}
                </div>

                <button
                  onClick={fetchInbox}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    darkMode
                      ? 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                  }`}
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh
                </button>
              </div>

              {messages.length === 0 ? (
                <div className="text-center py-12">
                  <div
                    className={`w-16 h-16 mx-auto rounded-xl flex items-center justify-center mb-4 ${
                      darkMode ? 'bg-gray-800' : 'bg-gray-100'
                    }`}
                  >
                    <Mail className={`w-8 h-8 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
                  </div>
                  <p className={`text-sm ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                    Waiting for emails...
                  </p>
                  <p className={`text-xs mt-2 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`}>
                    Auto-refreshing every 5 seconds
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((message, index) => (
                    <div
                      key={message.id}
                      onClick={() => fetchFullMessage(message.id)}
                      className={`p-4 rounded-xl cursor-pointer transition-all animate-slideUp ${
                        selectedMessage?.id === message.id
                          ? darkMode
                            ? 'bg-blue-500/20 border border-blue-500/30'
                            : 'bg-blue-50 border border-blue-200'
                          : darkMode
                          ? 'bg-gray-800/50 hover:bg-gray-800 border border-gray-700'
                          : 'bg-gray-50 hover:bg-gray-100 border border-gray-200'
                      }`}
                      style={{ animationDelay: `${index * 50}ms` }}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                              darkMode ? 'bg-gray-700' : 'bg-gray-200'
                            }`}
                          >
                            <span
                              className={`text-sm font-medium ${
                                darkMode ? 'text-gray-300' : 'text-gray-600'
                              }`}
                            >
                              {message.sender.charAt(0).toUpperCase()}
                            </span>
                          </div>
                          <span
                            className={`text-sm font-medium truncate ${
                              darkMode ? 'text-white' : 'text-gray-900'
                            }`}
                          >
                            {message.sender}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                            {formatDate(message.received_at)}
                          </span>
                          <Eye className={`w-4 h-4 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`} />
                        </div>
                      </div>
                      <p
                        className={`text-sm font-medium mb-1 truncate ${
                          darkMode ? 'text-gray-200' : 'text-gray-800'
                        }`}
                      >
                        {message.subject}
                      </p>
                      <p
                        className={`text-sm truncate ${darkMode ? 'text-gray-500' : 'text-gray-500'}`}
                      >
                        {message.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Message Modal */}
        {selectedMessage && (
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedMessage(null)}
          >
            <div
              className={`w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-slideUp ${
                darkMode ? 'bg-gray-900' : 'bg-white'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`p-6 border-b ${darkMode ? 'border-gray-800' : 'border-gray-100'}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          darkMode ? 'bg-gray-800' : 'bg-gray-100'
                        }`}
                      >
                        <span
                          className={`text-lg font-bold ${
                            darkMode ? 'text-gray-300' : 'text-gray-600'
                          }`}
                        >
                          {selectedMessage.sender.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p
                          className={`font-medium text-sm ${darkMode ? 'text-white' : 'text-gray-900'}`}
                        >
                          {selectedMessage.sender}
                        </p>
                        <p className={`text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                          {formatDate(selectedMessage.received_at)}
                        </p>
                      </div>
                    </div>
                    <h2
                      className={`text-xl font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}
                    >
                      {selectedMessage.subject}
                    </h2>
                  </div>
                  <button
                    onClick={() => setSelectedMessage(null)}
                    className={`p-2 rounded-lg transition-all ${
                      darkMode
                        ? 'hover:bg-gray-800 text-gray-400'
                        : 'hover:bg-gray-100 text-gray-500'
                    }`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className={`p-6 max-h-96 overflow-y-auto ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
                {loadingMessage ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className={`w-6 h-6 animate-spin ${darkMode ? 'text-gray-400' : 'text-gray-500'}`} />
                  </div>
                ) : selectedMessage.html && selectedMessage.html.length > 0 ? (
                  <div
                    className="prose prose-sm max-w-none"
                    dangerouslySetInnerHTML={{ __html: selectedMessage.html[0] }}
                  />
                ) : (
                  <p className="whitespace-pre-wrap">{selectedMessage.body}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <p className={`text-center text-xs mt-6 ${darkMode ? 'text-gray-600' : 'text-gray-400'}`}>
          For educational and testing purposes only. All data is automatically deleted after 10 minutes.
        </p>
      </div>
    </div>
  );
}

export default App;
