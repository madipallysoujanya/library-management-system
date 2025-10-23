import { useState, useEffect } from 'react';
import { Search, Calendar, ChevronDown } from 'lucide-react';

const API_URL = 'http://localhost:5003';

interface Library {
  _id: number;
  studentId: number;
  studentName: string;
  bookId: number;
  bookName: string;
  startDate: string;
  endDate: string;
}

interface Student {
  id: number;
  name: string;
}

interface Book {
  id: number;
  title: string;
}

export default function LibraryManagement() {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [filteredLibraries, setFilteredLibraries] = useState<Library[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingLibrary, setEditingLibrary] = useState<Library | null>(null);

  const [formData, setFormData] = useState({
    studentId: '',
    bookId: '',
    startDate: '',
    endDate: '',
  });

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    fetchLibraries();
    fetchStudents();
    fetchBooks();
  }, []);

  useEffect(() => {
    const filtered = libraries.filter(library =>
      library.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      library.bookName.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredLibraries(filtered);
    setCurrentPage(1);
  }, [searchTerm, libraries]);

  const fetchLibraries = async () => {
    try {
      const response = await fetch(`${API_URL}/api/libraries`);
      const data = await response.json();
      setLibraries(data);
      setFilteredLibraries(data);
    } catch (error) {
      console.error('Error fetching libraries:', error);
      alert('Failed to fetch library records');
    }
  };

  const fetchStudents = async () => {
    try {
      const response = await fetch(`${API_URL}/api/library/students`);
      const data = await response.json();
      setStudents(data);
    } catch (error) {
      console.error('Error fetching students:', error);
    }
  };

  const fetchBooks = async () => {
    try {
      const response = await fetch(`${API_URL}/api/library/books`);
      const data = await response.json();
      setBooks(data);
    } catch (error) {
      console.error('Error fetching books:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.studentId || !formData.bookId || !formData.startDate || !formData.endDate) {
      alert('All fields are required');
      return;
    }

    try {
      const url = editingLibrary
        ? `${API_URL}/api/libraries/${editingLibrary._id}`
        : `${API_URL}/api/libraries`;

      const method = editingLibrary ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: parseInt(formData.studentId),
          bookId: parseInt(formData.bookId),
          startDate: formData.startDate,
          endDate: formData.endDate,
        }),
      });

      if (response.ok) {
        alert(editingLibrary ? 'Library record updated successfully' : 'Library record created successfully');
        fetchLibraries();
        resetForm();
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to save library record');
      }
    } catch (error) {
      console.error('Error saving library record:', error);
      alert('Failed to save library record');
    }
  };

  const handleEdit = (library: Library) => {
    setEditingLibrary(library);
    setFormData({
      studentId: library.studentId.toString(),
      bookId: library.bookId.toString(),
      startDate: library.startDate.split('T')[0],
      endDate: library.endDate.split('T')[0],
    });
    setIsFormOpen(true);
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this library record?')) return;

    try {
      const response = await fetch(`${API_URL}/api/libraries/${id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        alert('Library record deleted successfully');
        fetchLibraries();
      }
    } catch (error) {
      console.error('Error deleting library record:', error);
      alert('Failed to delete library record');
    }
  };

  const resetForm = () => {
    setFormData({
      studentId: '',
      bookId: '',
      startDate: '',
      endDate: '',
    });
    setEditingLibrary(null);
    setIsFormOpen(false);
  };

  const totalPages = Math.ceil(filteredLibraries.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedLibraries = filteredLibraries.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold text-slate-800">Library Management</h2>
          <button
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
          >
            {isFormOpen ? 'Close Form' : 'Issue Book'}
          </button>
        </div>

        {isFormOpen && (
          <form onSubmit={handleSubmit} className="bg-slate-50 p-6 rounded-lg mb-6 border border-slate-200">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Student Name:</label>
                <div className="relative">
                  <select
                    value={formData.studentId}
                    onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                    required
                  >
                    <option value="">Select Student</option>
                    {students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-2.5 h-5 w-5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Book Name:</label>
                <div className="relative">
                  <select
                    value={formData.bookId}
                    onChange={(e) => setFormData({ ...formData, bookId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none"
                    required
                  >
                    <option value="">Select Book</option>
                    {books.map((book) => (
                      <option key={book.id} value={book.id}>
                        {book.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-2.5 h-5 w-5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Start Date:</label>
                <div className="relative">
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  <Calendar className="absolute right-3 top-2.5 h-5 w-5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">End Date:</label>
                <div className="relative">
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  />
                  <Calendar className="absolute right-3 top-2.5 h-5 w-5 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              <button
                type="submit"
                className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition"
              >
                Save
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2 bg-slate-300 text-slate-700 rounded-md hover:bg-slate-400 transition"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mb-4">
          <h3 className="text-lg font-semibold text-slate-800 mb-3">Library Table</h3>
          <div className="flex justify-end mb-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b-2 border-slate-300">
                <th className="text-left p-3 font-semibold text-slate-700">S. Name</th>
                <th className="text-left p-3 font-semibold text-slate-700">B Name</th>
                <th className="text-left p-3 font-semibold text-slate-700">Start Date</th>
                <th className="text-left p-3 font-semibold text-slate-700">End Date</th>
                <th className="text-left p-3 font-semibold text-slate-700">Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedLibraries.map((library) => (
                <tr key={library._id} className="border-b border-slate-200 hover:bg-slate-50">
                  <td className="p-3 text-slate-700">{library.studentName}</td>
                  <td className="p-3 text-slate-700">{library.bookName}</td>
                  <td className="p-3 text-slate-700">{new Date(library.startDate).toLocaleDateString()}</td>
                  <td className="p-3 text-slate-700">{new Date(library.endDate).toLocaleDateString()}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(library)}
                        className="px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition text-sm"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(library._id)}
                        className="px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 transition text-sm"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-4">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`px-3 py-1 rounded ${
                  currentPage === page
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                }`}
              >
                {page}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
