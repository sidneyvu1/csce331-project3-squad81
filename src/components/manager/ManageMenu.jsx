import React, { useState } from 'react';


function MenuRow({ menu_item, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState({
    name: menu_item.name,
    category: menu_item.category,
    price: String(menu_item.price)
  });

  function handleChange(event) {
    const { name, value } = event.target;
    setFields(fields => ({
      ...fields,
      [name]: value
    }));
  }

  async function remove() {
    if (!window.confirm(`Delete ${menu_item.name} from the menu?`)) return;
    setSaving(true);
    setError('');
    try {
      await onDelete(menu_item.menu_item_id);
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  async function save(event) {
    event.preventDefault();

    setSaving(true);
    setError('');
    try {
      await onUpdate(menu_item.menu_item_id, {
        ...fields,
        price: Number(fields.price)
      });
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
          <td><input name="name" aria-label="Item name" value={fields.name} onChange={handleChange} /></td>
          <td><input name="category" aria-label="Category" value={fields.category} onChange={handleChange} /></td>
          <td><input name="price" aria-label="Price" type="number" step="0.01" value={fields.price} onChange={handleChange} /></td>
          <td>
            <button type="button" className="manager-small-button" disabled={saving} onClick={save}>Save</button>
            <button type="button" className="manager-small-button" disabled={saving} onClick={() => { setFields({ name: menu_item.name, category: menu_item.category, price: String(menu_item.price) }); setError(''); setEditing(false); }}>Cancel</button>
            {error && <span className="menu-error" role="alert">{error}</span>}
          </td>
        </>
      ) : (
        <>
          <td>{menu_item.name}</td>
          <td>{menu_item.category}</td>
          <td>${Number(menu_item.price).toFixed(2)}</td>
          <td>
            <button type="button" className="manager-small-button" aria-label={`Edit ${menu_item.name}`} onClick={() => setEditing(true)}>Edit</button>
            <button type="button" className="manager-small-button" aria-label={`Delete ${menu_item.name}`} disabled={saving} onClick={remove}>Delete</button>
            {error && <span className="menu-error" role="alert">{error}</span>}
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
    <tr className="menu-add-row">
      <td><span className="sr-only">New item</span></td>
      <td><input name="name" aria-label="New item name" placeholder="New drink name" value={fields.name} onChange={handleChange} /></td>
      <td><input name="category" aria-label="New item category" placeholder="Category" value={fields.category} onChange={handleChange}/></td>
      <td><input name="price" aria-label="New item price" placeholder="0.00" type="number" step="0.01" value={fields.price} onChange={handleChange} /></td>
      <td>
        <button type="button" className="manager-small-button" disabled={saving} onClick={save}>Add</button>
        {error && <span className="menu-error" role="alert">{error}</span>}
      </td>
    </tr>
  );
}

export default function ManageMenu({ menuItems, onAdd, onUpdate, onDelete }) {
  return (
    <div className="inventory-table-scroll" role="region" aria-label="Menu table" tabIndex={0}>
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
        <tbody translate="no">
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