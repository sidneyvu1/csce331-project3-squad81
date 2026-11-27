import React, { useState } from 'react';


function MenuRow({ menu_item, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({
    name: menu_item.name,
    category: menu_item.category,
    price: menu_item.price
  });

  function handleChange(event) {
    const { name, value } = event.target;
    setFields(fields => ({
      ...fields,
      [name]: name === 'price' ? Number(value) : value
    }));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onUpdate(menu_item.menu_item_id, fields);
      setEditing(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  async function save(event) {
    event.preventDefault();

    setSaving(true);
    setError('');
    try {
      await onUpdate(menu_item.menu_item_id, fields);
      setEditing(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <tr>
      <th scope="row">{menu_item.menu_item_id}</th>
      {editing ? (
        <>
          <td><input name="name" value={fields.name} onChange={handleChange} /></td>
          <td><input name="category" value={fields.category} onChange={handleChange} /></td>
          <td><input name="price" type="number" step="0.01" value={fields.price} onChange={handleChange} /></td>
          <td>
            <button className="manager-small-button"  disabled={saving} onClick={save}>Save</button>
            <button className="manager-small-button" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
            {error && <span style={{color: 'red'}}>{error}</span>}
          </td>
        </>
      ) : (
        <>
          <td>{menu_item.name}</td>
          <td>{menu_item.category}</td>
          <td>{menu_item.price}</td>
          <td>
            <button className="manager-small-button" onClick={() => setEditing(true)}>Edit</button>
            <button className="manager-small-button" onClick={() => onDelete(menu_item.menu_item_id)}>Delete</button>
          </td>
        </>
      )}
    </tr>
  );
}


function AddMenuRow({ onAdd }) {
  const [fields, setFields] = useState({ name: '', category: '', price: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleChange(event) {
    const { name, value } = event.target;
    setFields(fields => ({
      ...fields,
      [name]: name === 'price' ? value : value
    }));
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onAdd({
        item_name: fields.name,
        menu_category: fields.category,
        price: Number(fields.price)
      });
      setFields({ name: '', category: '', price: '' });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td></td>
      <td><input name="name" value={fields.name} onChange={handleChange} /></td>
      <td><input name="category" value={fields.category} onChange={handleChange}/></td>
      <td><input name="price" type="number" step="0.01" value={fields.price} onChange={handleChange} /></td>
      <td>
        <button className="manager-small-button" disabled={saving} onClick={save}>Add</button>
        {error && <span style={{color: 'red'}}>{error}</span>}
      </td>
    </tr>
  );
}

export default function ManageMenu({ menuItems, onAdd, onUpdate, onDelete }) {
  return (
    <div className="inventory-table-scroll">
      <table className="inventory-table">
        <caption className="inventory-table-caption">Menu</caption>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col">Price</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          <AddMenuRow onAdd={onAdd} />
          {menuItems.map((menu_item) => (
            <MenuRow
              key={menu_item.menu_item_id}
              menu_item={menu_item}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

//fix add button class types and extra column for edit and delete