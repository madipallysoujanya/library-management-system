import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';

const API_URL = 'http://localhost:5001'; // Backend URL

interface Student {
  _id: string;
  name: string;
  class: string;
  photo_url?: string;
  video_url?: string;
}

export default function StudentManagement() {
  const [students, setStudents] = useState<Student[]>([]);
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [formData, setFormData] = useState({ name: '', class: '' });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    fetchStudents();
  }, []);

  useEffect(() => {
    const filtered = students.filter(student =>
      student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      student.class.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredStudents(filtered);
    setCurrentPage(1);
  }, [searchTerm, students]);

  const fetchStudents = async () => {
    try {
      const res = await fetch(`${API_URL}/api/students`);
      if (!res.ok) throw new Error('Failed to fetch students');
      const data = await res.json();
      setStudents(data);
      setFilteredStudents(data);
    } catch (err) {
      console.error(err);
      alert('Cannot fetch students. Backend must be running!');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.class) {
      alert('Name and Class are required');
      return;
    }

    const dataToSend = new FormData();
    dataToSend.append('name', formData.name);
    dataToSend.append('class', formData.class);
    if (photoFile) dataToSend.append('photo', photoFile);
    if (videoFile) dataToSend.append('video', videoFile);

    try {
      let res;
      if (editingStudent) {
        // Edit student
        res = await fetch(`${API_URL}/api/students/${editingStudent._id}`, {
          method: 'PUT',
          body: dataToSend,
        });
      } else {
        // Add new student
        res = await fetch(`${API_URL}/api/students/upload`, {
          method: 'POST',
          body: dataToSend,
        });
      }

      if (!res.ok) throw new Error('Operation failed');
      alert(editingStudent ? 'Student updated!' : 'Student added!');
      fetchStudents();
      resetForm();
    } catch (err) {
      console.error(err);
      alert('Error saving student');
    }
  };

  const handleEdit = (student: Student) => {
    setEditingStudent(student);
    setFormData({ name: student.name, class: student.class });
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure to delete?')) return;
    try {
      const res = await fetch(`${API_URL}/api/students/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      alert('Deleted successfully');
      fetchStudents();
    } catch (err) {
      console.error(err);
      alert('Error deleting student');
    }
  };

  const resetForm = () => {
    setFormData({ name: '', class: '' });
    setPhotoFile(null);
    setVideoFile(null);
    setEditingStudent(null);
    setIsFormOpen(false);
  };

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedStudents = filteredStudents.slice(startIndex, startIndex + itemsPerPage);

  return (
    <div className="space-y-6 p-6">
      <div className="bg-white rounded-lg shadow border p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold">Student Management</h2>
          <button
            onClick={() => setIsFormOpen(!isFormOpen)}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            {isFormOpen ? 'Close Form' : 'Add Student'}
          </button>
        </div>

        {isFormOpen && (
          <form onSubmit={handleSubmit} className="bg-slate-50 p-6 rounded mb-6 border">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label>Name:</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border p-2 rounded"
                  required
                />
              </div>
              <div>
                <label>Class:</label>
                <input
                  type="text"
                  value={formData.class}
                  onChange={(e) => setFormData({ ...formData, class: e.target.value })}
                  className="w-full border p-2 rounded"
                  required
                />
              </div>
              <div>
                <label>Photo:</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="w-full border p-2 rounded"
                />
              </div>
              <div>
                <label>Video:</label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                  className="w-full border p-2 rounded"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button type="submit" className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700">
                {editingStudent ? 'Update' : 'Save'}
              </button>
              <button type="button" onClick={resetForm} className="bg-gray-300 px-4 py-2 rounded hover:bg-gray-400">
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mb-4">
          <div className="relative w-1/2">
            <Search className="absolute left-2 top-2 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name or class"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full border pl-8 p-2 rounded"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-gray-100 border-b">
                <th className="p-2 text-left">Name</th>
                <th className="p-2 text-left">Class</th>
                <th className="p-2 text-left">Photo</th>
                <th className="p-2 text-left">Video</th>
                <th className="p-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedStudents.map((s) => (
                <tr key={s._id} className="border-b hover:bg-gray-50">
                  <td className="p-2">{s.name}</td>
                  <td className="p-2">{s.class}</td>
                  <td className="p-2">
                    {s.photo_url ? <img src={`${API_URL}${s.photo_url}`} className="w-12 h-12 object-cover rounded" /> : '-'}
                  </td>
                  <td className="p-2">
                    {s.video_url ? <video src={`${API_URL}${s.video_url}`} className="w-16 h-12" controls /> : '-'}
                  </td>
                  <td className="p-2 flex gap-2">
                    <button onClick={() => handleEdit(s)} className="bg-blue-100 text-blue-700 px-2 rounded hover:bg-blue-200">
                      Edit
                    </button>
                    <button onClick={() => handleDelete(s._id)} className="bg-red-100 text-red-700 px-2 rounded hover:bg-red-200">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-4">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => setCurrentPage(p)}
                className={`px-3 py-1 rounded ${currentPage === p ? 'bg-blue-600 text-white' : 'bg-gray-200 hover:bg-gray-300'}`}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}









// import { useState, useEffect } from 'react';
// import { Search, Edit, Trash2, X } from 'lucide-react';

// const API_URL = 'http://localhost:5001'; // Ensure this matches the backend port

// interface Student {
//   _id: number;
//   name: string;
//   class: string;
//   photo_url?: string;
//   video_url?: string;
// }

// export default function StudentManagement() {
//   const [students, setStudents] = useState<Student[]>([]);
//   const [filteredStudents, setFilteredStudents] = useState<Student[]>([]);
//   const [searchTerm, setSearchTerm] = useState('');
//   const [isFormOpen, setIsFormOpen] = useState(false);
//   const [editingStudent, setEditingStudent] = useState<Student | null>(null);
//   const [formData, setFormData] = useState({
//     name: '',
//     class: '',
//   });
//   const [photoFile, setPhotoFile] = useState<File | null>(null);
//   const [videoFile, setVideoFile] = useState<File | null>(null);
//   const [currentPage, setCurrentPage] = useState(1);
//   const itemsPerPage = 5;

//   useEffect(() => {
//     fetchStudents();
//   }, []);

//   useEffect(() => {
//     const filtered = students.filter(student =>
//       student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
//       student.class.toLowerCase().includes(searchTerm.toLowerCase())
//     );
//     setFilteredStudents(filtered);
//     setCurrentPage(1);
//   }, [searchTerm, students]);

//   const fetchStudents = async () => {
//     try {
//       const response = await fetch(`${API_URL}/api/students`);
//       if (!response.ok) {
//         throw new Error(`HTTP error! status: ${response.status}`);
//       }
//       const data = await response.json();
//       setStudents(data);
//       setFilteredStudents(data);
//     } catch (error) {
//       console.error('Error fetching students:', error);
//       alert('Failed to fetch students. Check the console for details.');
//     }
//   };

//   const handleSubmit = async (e: React.FormEvent) => {
//     e.preventDefault();
//     if (!formData.name || !formData.class) {
//       alert('Name and Class are required');
//       return;
//     }

//     const formDataToSend = new FormData();
//     formDataToSend.append('name', formData.name);
//     formDataToSend.append('class', formData.class);
//     if (photoFile) formDataToSend.append('photo', photoFile);
//     if (videoFile) formDataToSend.append('video', videoFile);

//     try {
//       if (editingStudent) {
//         const response = await fetch(`${API_URL}/api/students/${editingStudent._id}`, {
//           method: 'PUT',
//           body: formDataToSend,
//         });
//         if (response.ok) {
//           alert('Student updated successfully');
//         } else {
//           throw new Error('Failed to update student');
//         }
//       } else {
//         const response = await fetch(`${API_URL}/api/students/upload`, {
//           method: 'POST',
//           body: formDataToSend,
//         });
//         if (response.ok) {
//           alert('Student created successfully');
//         } else {
//           throw new Error('Failed to create student');
//         }
//       }
//       fetchStudents();
//       resetForm();
//     } catch (error) {
//       console.error('Error saving student:', error);
//       alert('Failed to save student');
//     }
//   };

//   const handleEdit = (student: Student) => {
//     setEditingStudent(student);
//     setFormData({
//       name: student.name,
//       class: student.class,
//     });
//     setIsFormOpen(true);
//   };

//   const handleDelete = async (id: number) => {
//     if (!confirm('Are you sure you want to delete this student?')) return;
//     try {
//       const response = await fetch(`${API_URL}/api/students/${id}`, {
//         method: 'DELETE',
//       });
//       if (response.ok) {
//         alert('Student deleted successfully');
//         fetchStudents();
//       } else {
//         throw new Error('Failed to delete student');
//       }
//     } catch (error) {
//       console.error('Error deleting student:', error);
//       alert('Failed to delete student');
//     }
//   };

//   const resetForm = () => {
//     setFormData({ name: '', class: '' });
//     setPhotoFile(null);
//     setVideoFile(null);
//     setEditingStudent(null);
//     setIsFormOpen(false);
//   };

//   const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
//   const startIndex = (currentPage - 1) * itemsPerPage;
//   const paginatedStudents = filteredStudents.slice(startIndex, startIndex + itemsPerPage);

//   return (
//     <div className="space-y-6">
//       <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
//         <div className="flex justify-between items-center mb-4">
//           <h2 className="text-xl font-semibold text-slate-800">Student Management</h2>
//           <button
//             onClick={() => setIsFormOpen(!isFormOpen)}
//             className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
//           >
//             {isFormOpen ? 'Close Form' : 'Add Student'}
//           </button>
//         </div>
//         {isFormOpen && (
//           <form onSubmit={handleSubmit} className="bg-slate-50 p-6 rounded-lg mb-6 border border-slate-200">
//             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
//               <div>
//                 <label className="block text-sm font-medium text-slate-700 mb-1">Name:</label>
//                 <input
//                   type="text"
//                   value={formData.name}
//                   onChange={(e) => setFormData({ ...formData, name: e.target.value })}
//                   className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
//                   required
//                 />
//               </div>
//               <div>
//                 <label className="block text-sm font-medium text-slate-700 mb-1">Class:</label>
//                 <input
//                   type="text"
//                   value={formData.class}
//                   onChange={(e) => setFormData({ ...formData, class: e.target.value })}
//                   className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
//                   required
//                 />
//               </div>
//               <div>
//                 <label className="block text-sm font-medium text-slate-700 mb-1">Photo:</label>
//                 <input
//                   type="file"
//                   accept="image/*"
//                   onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
//                   className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
//                 />
//               </div>
//               <div>
//                 <label className="block text-sm font-medium text-slate-700 mb-1">Video:</label>
//                 <input
//                   type="file"
//                   accept="video/*"
//                   onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
//                   className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
//                 />
//               </div>
//             </div>
//             <div className="flex gap-3 mt-4">
//               <button
//                 type="submit"
//                 className="px-6 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition"
//               >
//                 Save
//               </button>
//               <button
//                 type="button"
//                 onClick={resetForm}
//                 className="px-6 py-2 bg-slate-300 text-slate-700 rounded-md hover:bg-slate-400 transition"
//               >
//                 Cancel
//               </button>
//             </div>
//           </form>
//         )}
//         <div className="mb-4">
//           <h3 className="text-lg font-semibold text-slate-800 mb-3">Student Table</h3>
//           <div className="flex justify-end mb-3">
//             <div className="relative">
//               <Search className="absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
//               <input
//                 type="text"
//                 placeholder="Search..."
//                 value={searchTerm}
//                 onChange={(e) => setSearchTerm(e.target.value)}
//                 className="pl-10 pr-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
//               />
//             </div>
//           </div>
//         </div>
//         <div className="overflow-x-auto">
//           <table className="w-full border-collapse">
//             <thead>
//               <tr className="bg-slate-100 border-b-2 border-slate-300">
//                 <th className="text-left p-3 font-semibold text-slate-700">Name</th>
//                 <th className="text-left p-3 font-semibold text-slate-700">Class</th>
//                 <th className="text-left p-3 font-semibold text-slate-700">Photo</th>
//                 <th className="text-left p-3 font-semibold text-slate-700">Video</th>
//                 <th className="text-left p-3 font-semibold text-slate-700">Action</th>
//               </tr>
//             </thead>
//             <tbody>
//               {paginatedStudents.map((student) => (
//                 <tr key={student._id} className="border-b border-slate-200 hover:bg-slate-50">
//                   <td className="p-3 text-slate-700">{student.name}</td>
//                   <td className="p-3 text-slate-700">{student.class}</td>
//                   <td className="p-3">
//                     {student.photo_url ? (
//                       <img
//                         src={`${API_URL}${student.photo_url}`}
//                         alt="Student"
//                         className="w-12 h-12 object-cover rounded"
//                       />
//                     ) : (
//                       <span className="text-slate-400">-</span>
//                     )}
//                   </td>
//                   <td className="p-3">
//                     {student.video_url ? (
//                       <video
//                         src={`${API_URL}${student.video_url}`}
//                         className="w-16 h-12 object-cover rounded"
//                         controls={false}
//                       />
//                     ) : (
//                       <span className="text-slate-400">-</span>
//                     )}
//                   </td>
//                   <td className="p-3">
//                     <div className="flex gap-2">
//                       <button
//                         onClick={() => handleEdit(student)}
//                         className="px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition text-sm"
//                       >
//                         Edit
//                       </button>
//                       <button
//                         onClick={() => handleDelete(student._id)}
//                         className="px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 transition text-sm"
//                       >
//                         Delete
//                       </button>
//                     </div>
//                   </td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         </div>
//         {totalPages > 1 && (
//           <div className="flex justify-center gap-2 mt-4">
//             {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
//               <button
//                 key={page}
//                 onClick={() => setCurrentPage(page)}
//                 className={`px-3 py-1 rounded ${
//                   currentPage === page
//                     ? 'bg-blue-600 text-white'
//                     : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
//                 }`}
//               >
//                 {page}
//               </button>
//             ))}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }