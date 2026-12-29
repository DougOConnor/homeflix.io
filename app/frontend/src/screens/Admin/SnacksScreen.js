import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  Card, CardBody, Button, Input, Textarea, Switch, Chip,
  Modal, ModalContent, ModalHeader, ModalBody, ModalFooter,
} from '@heroui/react';
import { Icon } from '@iconify/react';
import { toast } from 'react-toastify';

import CropModal from '../../components/CropModal';
import { loadImage } from '../../utils/cropImage';

const emptyForm = { name: '', description: '', price: '' };

const errorMessage = (error, fallback) =>
    (error.response && error.response.data && error.response.data.error) || fallback;

const SnacksScreen = (props) => {
    const [snacks, setSnacks] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [editing, setEditing] = useState(null); // null | 'new' | snack object
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const fileInputRef = useRef(null);
    // What a chosen photo is for: a snack (upload right away) or 'form' (held until Save)
    const [photoTarget, setPhotoTarget] = useState(null);
    const [cropSrc, setCropSrc] = useState(null);
    const [formPhoto, setFormPhoto] = useState(null); // {blob, url} cropped but not saved yet

    const fetchSnacks = () => {
        axios.get('/api/v1/menu/all').then(response => {
            setSnacks(response.data);
            setLoaded(true);
        });
    }

    useEffect(() => {
        fetchSnacks();
    }, []);

    const openEditor = (snack) => {
        setConfirmingDelete(false);
        setFormPhoto(null);
        if (snack) {
            setEditing(snack);
            setForm({ name: snack.name, description: snack.description || '', price: snack.price != null ? snack.price.toString() : '' });
        } else {
            setEditing('new');
            setForm(emptyForm);
        }
    }

    const save = async () => {
        if (!form.name.trim()) {
            toast.error('Name is required');
            return;
        }
        setSaving(true);
        const price = form.price.toString().trim() === '' ? null : parseFloat(form.price);
        const payload = { name: form.name.trim(), description: form.description, price: (price === null || isNaN(price)) ? null : price };
        try {
            const response = editing === 'new'
                ? await axios.post('/api/v1/menu', payload)
                : await axios.post('/api/v1/menu/' + editing.snack_id, payload);
            if (formPhoto) {
                try {
                    await uploadPhoto(response.data.snack_id, formPhoto.blob);
                } catch (error) {
                    toast.error('Snack saved, but the photo failed: ' + errorMessage(error, 'upload failed'));
                }
            }
            toast.success(editing === 'new' ? 'Snack added' : 'Snack updated');
            setEditing(null);
            fetchSnacks();
        } catch (error) {
            toast.error(errorMessage(error, 'Could not save the snack'));
        } finally {
            setSaving(false);
        }
    }

    const deleteSnack = () => {
        if (!confirmingDelete) {
            setConfirmingDelete(true);
            return;
        }
        setSaving(true);
        axios.delete('/api/v1/menu/' + editing.snack_id).then(() => {
            toast.success('Snack deleted');
            setEditing(null);
            fetchSnacks();
        }).finally(() => setSaving(false));
    }

    const toggleAvailable = (snack, available) => {
        axios.post('/api/v1/menu/' + snack.snack_id, { available: available }).then(() => {
            fetchSnacks();
        });
    }

    const uploadPhoto = (snackId, blob) => {
        const data = new FormData();
        data.append('image', blob, 'photo.jpg');
        return axios.post('/api/v1/menu/' + snackId + '/image', data);
    }

    const pickPhoto = (target) => {
        setPhotoTarget(target);
        fileInputRef.current.click();
    }

    const onFileChosen = async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = null;
        if (!file) return;
        const url = URL.createObjectURL(file);
        try {
            await loadImage(url);
            setCropSrc(url);
        } catch (error) {
            URL.revokeObjectURL(url);
            toast.error("This browser can't open that image. Try a JPG or PNG.");
        }
    }

    const cropCurrentPhoto = () => {
        setPhotoTarget('form');
        setCropSrc(formPhoto ? formPhoto.url : editing.image_path);
    }

    const closeCrop = () => {
        if (cropSrc && cropSrc.startsWith('blob:') && !(formPhoto && formPhoto.url === cropSrc)) {
            URL.revokeObjectURL(cropSrc);
        }
        setCropSrc(null);
    }

    const onCropped = async (blob) => {
        if (photoTarget === 'form') {
            setFormPhoto({ blob: blob, url: URL.createObjectURL(blob) });
        } else {
            try {
                await uploadPhoto(photoTarget.snack_id, blob);
            } catch (error) {
                throw new Error(errorMessage(error, 'Upload failed'));
            }
            toast.success('Photo updated');
            fetchSnacks();
        }
        closeCrop();
    }

    const formPhotoUrl = formPhoto ? formPhoto.url : (editing && editing !== 'new' ? editing.image_path : null);

    return (
        <div className='w-full min-h-screen bg-spotlight flex justify-center'>
            <div className='w-full max-w-4xl px-4 md:px-8 pt-6 md:pt-10 pb-10 md:pb-16'>
                <div className='flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 md:mb-8'>
                    <div>
                        <h1 className='font-marquee text-4xl text-foreground tracking-wider mb-1'>Snacks</h1>
                        <p className='text-foreground/50 text-sm'>The concession stand — guests can add these at checkout.</p>
                    </div>
                    <Button
                        color='primary'
                        className='font-semibold uppercase tracking-wider flex-shrink-0'
                        startContent={<Icon icon="solar:add-circle-linear" height={18} />}
                        onClick={() => openEditor(null)}
                    >
                        Add Snack
                    </Button>
                </div>

                {
                    loaded && snacks.length === 0 ?
                    <div className='border border-dashed border-white/15 rounded-large p-12 text-center'>
                        <Icon icon="solar:chef-hat-linear" height={48} className='text-foreground/15 mb-3 inline-block' />
                        <p className='text-foreground/40'>No snacks yet. Add your first concession item.</p>
                    </div>
                    : null
                }

                <div className='grid grid-cols-1 lg:grid-cols-2 gap-4'>
                    {
                        snacks.map(snack => (
                            <Card key={snack.snack_id} className='bg-content1/80 border border-white/10'>
                                <CardBody className='p-4'>
                                    <div className='flex gap-4'>
                                        <button
                                            type='button'
                                            aria-label={'Change photo of ' + snack.name}
                                            className='w-20 h-20 rounded-medium bg-content2 flex items-center justify-center overflow-hidden flex-shrink-0 cursor-pointer group relative'
                                            onClick={() => pickPhoto(snack)}
                                        >
                                            {
                                                snack.image_path ?
                                                <img src={snack.image_path} alt={snack.name} className='w-full h-full object-cover' />
                                                : <Icon icon="solar:chef-hat-linear" height={28} className='text-foreground/25' />
                                            }
                                            {/* Always visible: touch screens have no hover */}
                                            <span className='absolute bottom-1 right-1 rounded-full bg-black/70 group-hover:bg-primary transition-colors p-1.5'>
                                                <Icon icon="solar:camera-linear" height={14} className='text-white' />
                                            </span>
                                        </button>
                                        <div className='min-w-0 flex-1'>
                                            <div className='flex items-start justify-between gap-2'>
                                                <p className='font-semibold text-foreground'>{snack.name}</p>
                                                {
                                                    snack.price != null ?
                                                    <Chip size='sm' variant='flat' color='secondary' className='font-semibold flex-shrink-0'>
                                                        ${snack.price.toFixed(2)}
                                                    </Chip>
                                                    : null
                                                }
                                            </div>
                                            <p className='text-xs text-foreground/50 mt-1 line-clamp-2'>{snack.description}</p>
                                            <div className='flex items-center justify-between mt-3'>
                                                <Switch
                                                    size='sm'
                                                    isSelected={snack.available}
                                                    onValueChange={(value) => toggleAvailable(snack, value)}
                                                >
                                                    <span className='text-xs text-foreground/60'>{snack.available ? 'Available' : 'Hidden'}</span>
                                                </Switch>
                                                <Button
                                                    size='sm'
                                                    variant='flat'
                                                    color='primary'
                                                    className='font-semibold'
                                                    startContent={<Icon icon="solar:pen-linear" height={14} />}
                                                    onClick={() => openEditor(snack)}
                                                >
                                                    Edit
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                </CardBody>
                            </Card>
                        ))
                    }
                </div>

                <input ref={fileInputRef} type='file' accept='image/*' className='hidden' onChange={onFileChosen} />

                <Modal isOpen={editing !== null} onClose={() => setEditing(null)} classNames={{base: "bg-content1 border border-white/10"}}>
                    <ModalContent>
                        <ModalHeader className='font-marquee text-2xl tracking-wide'>
                            {editing === 'new' ? 'Add Snack' : 'Edit Snack'}
                        </ModalHeader>
                        <ModalBody>
                            <div className='flex items-center gap-4'>
                                <div className='w-24 h-24 rounded-medium bg-content2 overflow-hidden flex items-center justify-center flex-shrink-0'>
                                    {
                                        formPhotoUrl ?
                                        <img src={formPhotoUrl} alt='' className='w-full h-full object-cover' />
                                        : <Icon icon="solar:chef-hat-linear" height={32} className='text-foreground/25' />
                                    }
                                </div>
                                <div className='flex flex-col items-start gap-2'>
                                    <Button size='sm' variant='flat' startContent={<Icon icon="solar:camera-linear" height={16} />} onClick={() => pickPhoto('form')}>
                                        {formPhotoUrl ? 'Change Photo' : 'Add Photo'}
                                    </Button>
                                    {
                                        formPhotoUrl ?
                                        <Button size='sm' variant='light' startContent={<Icon icon="solar:crop-linear" height={16} />} onClick={cropCurrentPhoto}>
                                            Crop
                                        </Button>
                                        : null
                                    }
                                </div>
                            </div>
                            <Input
                                label='Name'
                                variant='bordered'
                                value={form.name}
                                onChange={(e) => setForm({...form, name: e.target.value})}
                            />
                            <Textarea
                                label='Description'
                                variant='bordered'
                                minRows={2}
                                value={form.description}
                                onChange={(e) => setForm({...form, description: e.target.value})}
                            />
                            <Input
                                label='Price (optional)'
                                type='number'
                                min='0'
                                step='0.25'
                                variant='bordered'
                                description='Leave blank for no price.'
                                startContent={<span className='text-default-400'>$</span>}
                                value={form.price}
                                onChange={(e) => setForm({...form, price: e.target.value})}
                            />
                        </ModalBody>
                        <ModalFooter className={editing !== 'new' ? 'justify-between' : ''}>
                            {
                                editing !== 'new' ?
                                <Button
                                    color='danger'
                                    variant={confirmingDelete ? 'solid' : 'flat'}
                                    startContent={<Icon icon="solar:trash-bin-trash-linear" height={16} />}
                                    onClick={deleteSnack}
                                    isDisabled={saving}
                                >
                                    {confirmingDelete ? 'Confirm Delete' : 'Delete'}
                                </Button>
                                : null
                            }
                            <div className='flex gap-2'>
                                <Button variant='light' onClick={() => setEditing(null)} isDisabled={saving}>Cancel</Button>
                                <Button color='primary' className='font-semibold uppercase tracking-wider' onClick={save} isLoading={saving}>
                                    Save
                                </Button>
                            </div>
                        </ModalFooter>
                    </ModalContent>
                </Modal>

                <CropModal src={cropSrc} onClose={closeCrop} onCropped={onCropped} />
            </div>
        </div>
    );
}

export default SnacksScreen;
