import { useState } from 'react';
import StudentManagement from './components/StudentManagement';
import BookManagement from './components/BookManagement';
import LibraryManagement from './components/LibraryManagement';

function App() {
  const [activeTab, setActiveTab] = useState<'student' | 'book' | 'library'>('student');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <header className="bg-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <h1 className="text-3xl font-bold text-slate-800">Library Management System - CRUD</h1>
          <p className="text-slate-600 mt-1">Microservices Architecture</p>
        </div>
      </header>

      <nav className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex space-x-1">
            <button
              onClick={() => setActiveTab('student')}
              className={`px-6 py-3 font-medium transition-all ${
                activeTab === 'student'
                  ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                  : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              1. Student
            </button>
            <button
              onClick={() => setActiveTab('book')}
              className={`px-6 py-3 font-medium transition-all ${
                activeTab === 'book'
                  ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                  : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              2. Book
            </button>
            <button
              onClick={() => setActiveTab('library')}
              className={`px-6 py-3 font-medium transition-all ${
                activeTab === 'library'
                  ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                  : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              3. Library
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {activeTab === 'student' && <StudentManagement />}
        {activeTab === 'book' && <BookManagement />}
        {activeTab === 'library' && <LibraryManagement />}
      </main>
    </div>
  );
}

export default App;
