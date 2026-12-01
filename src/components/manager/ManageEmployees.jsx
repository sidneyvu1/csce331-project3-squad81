import React, { useState } from 'react';


function EmployeesRow({ employee, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
  
    setSaving(true);
    setError('');
    try {
      setEditing(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <tr>
      <th scope="row">{employee.employee_id}</th>
      <td translate="no" className="notranslate">{employee.first_name}</td>
      <td translate="no" className="notranslate">{employee.last_name}</td>
      <td><span className={`role-badge role-${String(employee.role).toLowerCase()}`}>{employee.role}</span></td>
      <td>${Number(employee.hourly_wage).toFixed(2)}<small>per hour</small></td>
    </tr>
  );
}

export default function ManageEmployees({ employees, onUpdate }) {
  return (
    <div className="inventory-table-scroll" role="region" aria-label="Employees table" tabIndex={0}>
      <table className="inventory-table">
        <caption className="inventory-table-caption">Employees</caption>
        <thead><tr><th scope="col">ID</th><th scope="col">First Name</th><th scope="col">Last Name</th><th scope="col">Role</th><th scope="col">Wage</th></tr></thead>
        <tbody>{employees.map((employee) => <EmployeesRow key={employee.employee_id} employee={employee} onUpdate={onUpdate} />)}</tbody>
      </table>
    </div>
  );
}

//double check all items cleared