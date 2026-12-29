'use strict';

import React from 'react';
import PropTypes from 'prop-types';
import ReactModal from 'react-modal';

class ListField extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      showInputModal: false,
      itemToAdd: '',
      selectedIndex: 0,
    };

    this.addClick = this.addClick.bind(this);
    this.removeClick = this.removeClick.bind(this);
    this.upClick = this.upClick.bind(this);
    this.downClick = this.downClick.bind(this);
    this.cancelAdd = this.cancelAdd.bind(this);
    this.itemToAddChanged = this.itemToAddChanged.bind(this);
    this.selectItem = this.selectItem.bind(this);
    this.saveItem = this.saveItem.bind(this);
  }

  componentDidUpdate() {
    const { length } = this.value;
    const clampedIndex =
      length > 0
        ? Math.min(Math.max(this.state.selectedIndex, 0), length - 1)
        : 0;
    if (clampedIndex !== this.state.selectedIndex) {
      this.setState({ selectedIndex: clampedIndex });
    }
  }

  render() {
    const selectedIndex = this.getSelectedIndex();
    const selectedValue = selectedIndex >= 0 ? String(selectedIndex) : '';

    return (
      <div className={`field field-list key-${this.field.key}`}>
        <div className="field-label" aria-label={this.label}>
          {this.label}
        </div>
        <div>
          <div>
            <select
              style={this.style}
              className="ep-list"
              size={this.size}
              value={selectedValue}
              onChange={this.selectItem}
            >
              {this.value.map((item, index) => (
                <option value={String(index)} key={index} aria-label={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="ep-list-button-container">
            <button
              className="ep-list-button"
              onClick={this.addClick}
              aria-label="Add"
              disabled={this.max > 0 && this.length >= this.max}
            >
              <span className="ep-list-button-text">+</span>
            </button>
            <button
              className="ep-list-button"
              onClick={this.removeClick}
              aria-label="Remove"
              disabled={this.min >= this.length}
            >
              <span className="ep-list-button-text">-</span>
            </button>
            {this.orderable && (
              <React.Fragment>
                <button
                  className="ep-list-button"
                  onClick={this.upClick}
                  aria-label="Move up"
                >
                  <span className="ep-list-button-text">↑</span>
                </button>
                <button
                  className="ep-list-button"
                  onClick={this.downClick}
                  aria-label="Move down"
                >
                  <span className="ep-list-button-text">↓</span>
                </button>
              </React.Fragment>
            )}
          </div>
          <ReactModal
            style={this.modalStyle}
            shouldCloseOnOverlayClick={true}
            isOpen={this.state.showInputModal}
            contentLabel="Add Item"
            closeTimeoutMS={this.modalCloseTimeoutMS}
          >
            <div className="ep-list-modal-container">
              <div className="ep-list-modal-input-container">
                <label className="ep-list-modal-input-label">
                  {this.addItemLabel}
                </label>
                <input
                  className="ep-list-modal-input"
                  type="text"
                  value={this.state.itemToAdd}
                  autoFocus={true}
                  onChange={this.itemToAddChanged}
                  aria-label={this.addItemLabel}
                />
              </div>
              <div className="ep-list-modal-button-container">
                <button
                  className="ep-list-modal-button"
                  onClick={this.cancelAdd}
                  aria-label="Cancel"
                >
                  Cancel
                </button>
                {(this.addItemValidator.test(this.state.itemToAdd) && (
                  <button
                    className="ep-list-modal-button"
                    onClick={this.saveItem}
                    aria-label="Save"
                  >
                    Save
                  </button>
                )) || (
                  <button
                    className="ep-list-modal-button"
                    disabled
                    aria-label="Save"
                  >
                    Save
                  </button>
                )}
              </div>
            </div>
          </ReactModal>
        </div>
        {this.help && <span className="help">{this.help}</span>}
      </div>
    );
  }

  selectItem(e) {
    const nextIndex =
      e.target.selectedIndex >= 0
        ? e.target.selectedIndex
        : Number.parseInt(e.target.value, 10);
    if (Number.isInteger(nextIndex) && nextIndex >= 0) {
      this.setState({ selectedIndex: nextIndex });
    }
  }

  itemToAddChanged(e) {
    this.setState({ itemToAdd: e.target.value });
  }

  addClick() {
    this.setState({ showInputModal: true });
  }

  cancelAdd() {
    this.setState({ showInputModal: false, itemToAdd: '' });
  }

  saveItem() {
    if (
      this.state.itemToAdd !== undefined &&
      this.state.itemToAdd !== null &&
      this.state.itemToAdd !== ''
    ) {
      this.props.onChange([...this.value, this.state.itemToAdd]);
    }

    this.setState({ showInputModal: false, itemToAdd: '' });
  }

  getSelectedIndex() {
    const { length } = this.value;
    if (length === 0) {
      return -1;
    }

    return Math.min(Math.max(this.state.selectedIndex, 0), length - 1);
  }

  removeClick() {
    const selectedIndex = this.getSelectedIndex();
    if (selectedIndex >= 0) {
      const nextValue = this.value.filter(
        (item, index) => index !== selectedIndex
      );
      const nextSelectedIndex =
        nextValue.length > 0
          ? Math.min(selectedIndex, nextValue.length - 1)
          : 0;
      this.setState({ selectedIndex: nextSelectedIndex });
      this.props.onChange(nextValue);
    }
  }

  upClick() {
    const selectedIndex = this.getSelectedIndex();
    if (selectedIndex >= 1) {
      const newIndex = selectedIndex - 1;
      this.props.onChange([
        ...this.value.slice(0, newIndex),
        this.value[selectedIndex],
        this.value[newIndex],
        ...this.value.slice(selectedIndex + 1),
      ]);
      this.setState({ selectedIndex: newIndex });
    }
  }

  downClick() {
    const selectedIndex = this.getSelectedIndex();
    if (selectedIndex >= 0 && selectedIndex <= this.value.length - 2) {
      const newIndex = selectedIndex + 1;
      this.props.onChange([
        ...this.value.slice(0, selectedIndex),
        this.value[newIndex],
        this.value[selectedIndex],
        ...this.value.slice(newIndex + 1),
      ]);
      this.setState({ selectedIndex: newIndex });
    }
  }

  get field() {
    return this.props.field;
  }

  get value() {
    return this.props.value || [];
  }

  get label() {
    return this.field.label;
  }

  get inputType() {
    return this.field.inputType || 'list';
  }

  get orderable() {
    return this.field.orderable || false;
  }

  get size() {
    return this.field.size || 10;
  }

  get length() {
    const { value } = this;
    return Array.isArray(value) ? value.length : value ? 1 : 0;
  }

  get min() {
    return Math.max(this.field.min || 0, 0);
  }

  get max() {
    return Math.max(this.field.max || 0, 0);
  }

  get help() {
    return this.field.help;
  }

  get style() {
    return this.field.style || {};
  }

  get modalStyle() {
    return (
      this.field.modalStyle || {
        overlay: {
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
        },
        content: {
          top: '50%',
          left: '50%',
          bottom: 'auto',
          right: 'auto',
          marginRight: '-50%',
          transform: 'translate(-50%, -50%)',
          width: '300px',
        },
      }
    );
  }

  get modalCloseTimeoutMS() {
    return this.field.modalCloseTimeoutMS ?? 100;
  }

  get addItemLabel() {
    return this.field.addItemLabel || 'Add Item';
  }

  get addItemValidator() {
    if (this.field.addItemValidator) {
      const string_ = this.field.addItemValidator;
      const lastSlash = string_.lastIndexOf('/');
      const validator = new RegExp(
        string_.slice(1, lastSlash),
        string_.slice(lastSlash + 1)
      );

      return validator;
    }

    return /.+/;
  }
}

ListField.propTypes = {
  field: PropTypes.object,
  value: PropTypes.array,
  onChange: PropTypes.func,
};

export default ListField;
