import React, { useEffect, useState } from 'react';
import Cropper from 'react-easy-crop';
import { Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Slider } from '@heroui/react';
import { Icon } from '@iconify/react';
import { toast } from 'react-toastify';

import { cropToBlob } from '../utils/cropImage';

// Square crop. props: src (image URL, null = closed), onClose, onCropped(blob) => promise
const CropModal = (props) => {
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [area, setArea] = useState(null);
    const [ready, setReady] = useState(false);
    const [working, setWorking] = useState(false);

    // The cropper measures its box on mount, so wait for the modal's opening
    // animation to finish or the frame ends up the wrong size.
    useEffect(() => {
        setCrop({ x: 0, y: 0 });
        setZoom(1);
        setArea(null);
        setReady(false);
        if (!props.src) return undefined;
        const timer = setTimeout(() => setReady(true), 300);
        return () => clearTimeout(timer);
    }, [props.src]);

    const apply = async () => {
        setWorking(true);
        try {
            const blob = await cropToBlob(props.src, area);
            await props.onCropped(blob);
        } catch (error) {
            toast.error(error.message || 'Could not crop that image');
        } finally {
            setWorking(false);
        }
    }

    return (
        <Modal
            isOpen={!!props.src}
            onClose={props.onClose}
            isDismissable={false}
            placement='center'
            classNames={{base: "bg-content1 border border-white/10"}}
        >
            <ModalContent>
                <ModalHeader className='flex flex-col gap-1'>
                    <span className='font-marquee text-2xl tracking-wide'>Crop Photo</span>
                    <span className='text-sm font-normal text-foreground/50'>Drag to position. Pinch or use the slider to zoom.</span>
                </ModalHeader>
                <ModalBody>
                    <div className='relative w-full aspect-square max-h-[50vh] rounded-large overflow-hidden bg-black'>
                        {
                            ready ?
                            <Cropper
                                image={props.src}
                                crop={crop}
                                zoom={zoom}
                                maxZoom={4}
                                aspect={1}
                                objectFit="cover"
                                onCropChange={setCrop}
                                onZoomChange={setZoom}
                                onCropComplete={(_, pixels) => setArea(pixels)}
                            />
                            : null
                        }
                    </div>
                    <Slider
                        aria-label='Zoom'
                        size='sm'
                        color='primary'
                        minValue={1}
                        maxValue={4}
                        step={0.01}
                        value={zoom}
                        onChange={(value) => setZoom(Array.isArray(value) ? value[0] : value)}
                        startContent={<Icon icon="solar:gallery-linear" height={16} className='text-foreground/50' />}
                        endContent={<Icon icon="solar:gallery-linear" height={24} className='text-foreground/50' />}
                        className='py-2'
                    />
                </ModalBody>
                <ModalFooter>
                    <Button variant='light' onClick={props.onClose} isDisabled={working}>Cancel</Button>
                    <Button
                        color='primary'
                        className='font-semibold uppercase tracking-wider'
                        onClick={apply}
                        isLoading={working}
                        isDisabled={!area}
                    >
                        Use Photo
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}

export default CropModal;
