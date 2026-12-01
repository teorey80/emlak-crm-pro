import { useCrmRecord } from '../utils/useCrmRecord';
import EntityTags from '../components/EntityTags';
import ActivityListingLink from '../components/ActivityListingLink';
import React, { useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { MapPin, Maximize, Bed, Bath, Thermometer, ArrowLeft, Edit, Share2, Clock, DollarSign, FileCheck, Layout, User, Map, SearchCheck, TrendingUp, Eye, Phone, Calendar, Activity, Target, BarChart3, X, Banknote, Ban, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import SaleForm from '../components/SaleForm';
import RentalForm from '../components/RentalForm';
import DocumentManager from '../components/DocumentManager';
import { Sale } from '../types';
import { compressImage, isCloudinaryConfigured, uploadMultipleToCloudinary } from '../services/cloudinaryService';

const PropertyDetail: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { properties, activities, requests, session, userProfile, teamMembers, customers, updateProperty, deleteProperty, addSale, deleteSale, addActivity, sales } = useData();
    const { record: property, loading: recordLoading, error: recordError } = useCrmRecord('properties', id, properties);
    const [showSaleForm, setShowSaleForm] = useState(false);
    const [showRentalForm, setShowRentalForm] = useState(false);
    const [showStatusModal, setShowStatusModal] = useState<'pasif' | 'kapora' | null>(null);
    const [inactiveReason, setInactiveReason] = useState('');
    const [cancelingSale, setCancelingSale] = useState(false);
    const [uploadingImages, setUploadingImages] = useState(false);
    const [settingCover, setSettingCover] = useState(false);
    const [coverImages, setCoverImages] = useState<{ propertyId: string; images: string[] } | null>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);

    // Find sale for this property
    const propertySale = sales.find(s => s.propertyId === id || s.property_id === id);
    const [customReason, setCustomReason] = useState('');
    const [kaporaAmount, setKaporaAmount] = useState('');
    const [kaporaDate, setKaporaDate] = useState(new Date().toISOString().split('T')[0]);
    const [kaporaBuyerId, setKaporaBuyerId] = useState('');
    const [kaporaNotes, setKaporaNotes] = useState('');

    // Privacy Check
    const isOwner = session?.user?.id === property?.user_id || userProfile?.role === 'broker';
    const [deleting, setDeleting] = useState(false);
    const handleDeleteProperty = async () => {
        if (!property || deleting) return;
        if (!window.confirm(`"${property.title}" ilanını kalıcı olarak silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`)) return;
        setDeleting(true);
        try {
            await deleteProperty(property.id);
            toast.success('İlan silindi.');
            navigate('/properties');
        } catch (error) {
            console.error('İlan silme hatası:', error);
            toast.error('İlan silinemedi. Bağlı satış/kiralama kaydı varsa önce onu iptal edin.');
            setDeleting(false);
        }
    };

    if (recordLoading || recordError) return <p role="status" className="p-8">{recordError || 'Kayıt yükleniyor…'}</p>;
    if (!property) {
        return <div className="p-10 text-center text-gray-500 dark:text-slate-400">İlan bulunamadı.</div>;
    }

    const propertyImages = coverImages?.propertyId === property.id ? coverImages.images : property.images || [];

    const handleSetCover = async (index: number) => {
        if (!isOwner || index <= 0 || index >= propertyImages.length || settingCover) return;

        const images = [propertyImages[index], ...propertyImages.filter((_, imageIndex) => imageIndex !== index)];
        setSettingCover(true);
        try {
            await updateProperty({ id: property.id, images });
            setCoverImages({ propertyId: property.id, images });
            toast.success('Kapak görseli güncellendi.');
        } catch (error) {
            console.error('Kapak görseli güncelleme hatası:', error);
            toast.error('Kapak görseli güncellenemedi. Lütfen tekrar deneyin.');
        } finally {
            setSettingCover(false);
        }
    };

    const handleAddImages = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget;
        const selectedFiles = Array.from(input.files || []);
        input.value = '';

        if (selectedFiles.length === 0) return;
        if (!isOwner) {
            toast.error('Bu ilana görsel ekleme yetkiniz bulunmuyor.');
            return;
        }

        const imageFiles = selectedFiles.filter((file) => file.type.startsWith('image/'));
        if (imageFiles.length === 0) {
            toast.error('Lütfen geçerli bir görsel dosyası seçin.');
            return;
        }
        if (!isCloudinaryConfigured()) {
            toast.error('Görsel yükleme servisi yapılandırılmamış.');
            return;
        }

        setUploadingImages(true);
        toast.loading(`${imageFiles.length} görsel hazırlanıyor...`, { id: 'property-image-upload' });

        try {
            const compressedFiles = await Promise.all(imageFiles.map((file) => compressImage(file)));
            toast.loading(`${compressedFiles.length} görsel yükleniyor...`, { id: 'property-image-upload' });

            const results = await uploadMultipleToCloudinary(
                compressedFiles,
                'emlak-crm/properties'
            );
            const uploadedUrls = results.filter((result) => result.url).map((result) => result.url);
            const failedCount = results.length - uploadedUrls.length;

            if (uploadedUrls.length === 0) {
                throw new Error(results[0]?.error || 'Görseller yüklenemedi.');
            }

            const images = [...propertyImages, ...uploadedUrls];
            await updateProperty({ id: property.id, images });
            setCoverImages({ propertyId: property.id, images });

            if (failedCount > 0) {
                toast.success(`${uploadedUrls.length} görsel eklendi, ${failedCount} görsel yüklenemedi.`, { id: 'property-image-upload' });
            } else {
                toast.success(`${uploadedUrls.length} görsel başarıyla eklendi.`, { id: 'property-image-upload' });
            }
        } catch (error) {
            console.error('Portföy görseli ekleme hatası:', error);
            const message = error instanceof Error ? error.message : 'Görseller eklenirken bir hata oluştu.';
            toast.error(message, { id: 'property-image-upload' });
        } finally {
            setUploadingImages(false);
        }
    };

    // Filter activities related to this property
    const propertyActivities = activities.filter(a => a.propertyId === id || a.shown_properties?.some(item => item.propertyId === id)).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Calculate Performance Metrics
    const calculatePerformanceMetrics = () => {
        const now = new Date();
        const listingDate = property?.listingDate ? new Date(property.listingDate) : now;
        const daysOnMarket = Math.floor((now.getTime() - listingDate.getTime()) / (1000 * 60 * 60 * 24));

        // Count activity types
        const showings = propertyActivities.filter(a => a.type === 'Yer Gösterimi').length;
        const calls = propertyActivities.filter(a => a.type === 'Gelen Arama' || a.type === 'Giden Arama').length;
        const totalActivities = propertyActivities.length;

        // Calculate positive/negative ratio
        const positiveActivities = propertyActivities.filter(a => a.status === 'Olumlu').length;
        const negativeActivities = propertyActivities.filter(a => a.status === 'Olumsuz').length;

        // Interest score (0-100)
        let interestScore = 0;
        if (totalActivities > 0) {
            const activityScore = Math.min(totalActivities * 10, 40); // Max 40 points
            const showingScore = Math.min(showings * 15, 30); // Max 30 points
            const positiveRatio = totalActivities > 0 ? (positiveActivities / totalActivities) * 30 : 0; // Max 30 points
            interestScore = Math.round(activityScore + showingScore + positiveRatio);
        }

        // Last activity date
        const lastActivity = propertyActivities[0]?.date || null;

        // Price per sqm
        const pricePerSqm = property?.area ? Math.round(property.price / property.area) : 0;

        return {
            daysOnMarket,
            showings,
            calls,
            totalActivities,
            positiveActivities,
            negativeActivities,
            interestScore,
            lastActivity,
            pricePerSqm
        };
    };

    const metrics = property ? calculatePerformanceMetrics() : null;

    // Find matching requests
    const matchingRequests = requests.filter(req => {
        // Basic matching logic
        const matchType = req.type === property.type;
        const matchPrice = property.price >= req.minPrice && property.price <= req.maxPrice;
        const matchCity = req.city === property.city;
        const matchDistrict = req.district === 'Tümü' || req.district === property.district;

        return matchType && matchPrice && matchCity && matchDistrict;
    });

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Breadcrumb & Back */}
            <button onClick={() => navigate(-1)} className="flex items-center text-gray-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 transition-colors text-sm mb-2">
                <ArrowLeft className="w-4 h-4 mr-1" />
                Listeye Dön
            </button>

            <div className="flex flex-col lg:flex-row gap-8">
                {/* Main Content Left Column */}
                <div className="flex-1 space-y-6">
                    {/* Header Info */}
                    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 transition-colors">
                        <div className="flex justify-between items-start">
                            <div>
                                <h1 className="text-2xl font-bold text-slate-800 dark:text-white">{property.title}</h1><EntityTags type="property" id={property.id} detailed editable/>
                                <div className="flex items-center text-gray-500 dark:text-slate-400 mt-1">
                                    <MapPin className="w-4 h-4 mr-1" />
                                    {property.location}
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-gray-400 dark:text-slate-500">Emlak ID: {property.id}</p>
                                <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">
                                    {property.price != null ? `${property.price.toLocaleString('tr-TR')} ₺` : '—'}
                                </p>
                            </div>
                            {/* Status Badge */}
                            {(() => {
                                const status = property.listingStatus || property.listing_status || 'Aktif';
                                const statusColors: Record<string, string> = {
                                    'Aktif': 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800',
                                    'Pasif': 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600',
                                    'Kapora Alındı': 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800',
                                    'Satıldı': 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800',
                                    'Kiralandı': 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800'
                                };
                                return (
                                    <span className={`mt-2 inline-block px-3 py-1 text-xs font-bold rounded-full border ${statusColors[status] || statusColors['Aktif']}`}>
                                        {status}
                                        {status === 'Kapora Alındı' && property.depositAmount && ` - ${property.depositAmount.toLocaleString('tr-TR')} ₺`}
                                    </span>
                                );
                            })()}
                        </div>
                    </div>

                    {/* Images Grid */}
                    {propertyImages.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-96">
                            <div className="md:col-span-2 h-64 md:h-full relative group cursor-pointer overflow-hidden rounded-2xl">
                                <img src={propertyImages[0]} alt={property.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                                <div className="absolute bottom-4 right-4 bg-black/50 text-white px-3 py-1 rounded-full text-xs backdrop-blur-sm flex items-center">
                                    <Maximize className="w-3 h-3 mr-1" />
                                    Tüm Fotoğraflar ({propertyImages.length})
                                </div>
                            </div>
                            {propertyImages.slice(1).map((img, idx) => (
                                <div key={img || idx} className="hidden md:block h-full relative rounded-2xl overflow-hidden">
                                    <img src={img} alt={`${property.title} ${idx + 2}`} className="w-full h-full object-cover" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="h-72 rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex flex-col items-center justify-center text-center px-6">
                            <div className="w-14 h-14 rounded-2xl bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center mb-3">
                                <ImagePlus className="w-7 h-7 text-sky-600 dark:text-sky-400" />
                            </div>
                            <p className="font-semibold text-slate-700 dark:text-slate-200">Henüz görsel eklenmedi</p>
                            <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">Sağdaki Görsel Ekle düğmesiyle fotoğraf yükleyebilirsiniz.</p>
                        </div>
                    )}

                    {isOwner && propertyImages.length > 1 && (
                        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-gray-100 dark:border-slate-700">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200 mb-3">Kapak görseli seç</p>
                            <div className="flex gap-3 overflow-x-auto pb-2">
                                {propertyImages.map((img, index) => (
                                    <div key={`${img}-${index}`} className="relative shrink-0 w-28">
                                        <img src={img} alt={`${property.title} fotoğraf ${index + 1}`} className="w-28 h-20 object-cover rounded-lg" />
                                        {index === 0 ? (
                                            <span className="block mt-1 text-xs font-medium text-sky-600 dark:text-sky-400">Kapak</span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleSetCover(index)}
                                                disabled={settingCover || uploadingImages}
                                                className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                                                aria-label={`${index + 1}. fotoğrafı kapak yap`}
                                            >
                                                Kapak Yap
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Matching Requests Section - NEW */}
                    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-r from-white to-indigo-50/30 dark:from-slate-800 dark:to-indigo-900/20 transition-colors">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="bg-indigo-600 p-1.5 rounded-lg">
                                <SearchCheck className="w-5 h-5 text-white" />
                            </div>
                            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Eşleşen Müşteri Talepleri ({matchingRequests.length})</h3>
                        </div>

                        {matchingRequests.length > 0 ? (
                            <div className="grid grid-cols-1 gap-4">
                                {matchingRequests.map(req => (
                                    <div key={req.id} className="bg-white dark:bg-slate-700/50 border border-indigo-100 dark:border-slate-600 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shadow-sm hover:shadow-md transition-all">
                                        <div>
                                            <h4 className="font-bold text-slate-800 dark:text-white">{req.customerName}</h4>
                                            <p className="text-sm text-gray-500 dark:text-slate-300">{req.type} • {(req.minPrice ?? 0).toLocaleString()} - {(req.maxPrice ?? 0).toLocaleString()} {req.currency}</p>
                                            <p className="text-xs text-gray-400 dark:text-slate-400 mt-1">Not: {req.notes}</p>
                                        </div>
                                        <Link to={`/requests/${req.id}`} className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 bg-indigo-50 dark:bg-indigo-900/30 px-4 py-2 rounded-lg transition-colors whitespace-nowrap">
                                            Talebi İncele
                                        </Link>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-gray-500 dark:text-slate-400 text-sm italic">Bu ilanla eşleşen bir müşteri talebi bulunamadı.</p>
                        )}
                    </div>

                    {/* General Info Grid */}
                    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 transition-colors">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4 border-b border-gray-100 dark:border-slate-700 pb-2">Genel Bilgiler</h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Emlak Tipi</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{property.type}</span>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Konum</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{property.location}</span>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Oda Sayısı</span>
                                <div className="flex items-center gap-2">
                                    <Bed className="w-4 h-4 text-gray-400 dark:text-slate-500" />
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">{property.rooms}</span>
                                </div>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Metrekare</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{property.area} m²</span>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Isıtma Tipi</span>
                                <div className="flex items-center gap-2">
                                    <Thermometer className="w-4 h-4 text-gray-400 dark:text-slate-500" />
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">{property.heating}</span>
                                </div>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-1">Banyo Sayısı</span>
                                <div className="flex items-center gap-2">
                                    <Bath className="w-4 h-4 text-gray-400 dark:text-slate-500" />
                                    <span className="font-semibold text-slate-700 dark:text-slate-200">{property.bathrooms}</span>
                                </div>
                            </div>
                        </div>

                        {property.site && (
                            <div className="mt-6 pt-4 border-t border-gray-100 dark:border-slate-700">
                                <span className="text-xs text-gray-400 dark:text-slate-500 block mb-2">Site</span>
                                <div className="bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 p-3 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 flex justify-between items-center">
                                    {property.site}
                                    <button className="text-sky-600 dark:text-sky-400 text-xs hover:underline">Site Detayları</button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Map Placeholder */}
                    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 transition-colors">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Konum</h3>
                        <div className="w-full h-64 bg-blue-50 dark:bg-slate-700 rounded-xl flex items-center justify-center relative overflow-hidden">
                            <div className="absolute inset-0 opacity-20 bg-[url('https://upload.wikimedia.org/wikipedia/commons/e/ec/Istanbul_map.png')] bg-cover bg-center"></div>
                            <div className="z-10 flex flex-col items-center">
                                <MapPin className="w-10 h-10 text-red-500 drop-shadow-lg animate-bounce" />
                                <span className="text-xs font-bold text-slate-600 bg-white dark:bg-slate-800 dark:text-slate-200 px-2 py-1 rounded shadow mt-1">{property.location}</span>
                            </div>
                        </div>
                    </div>

                    {/* Property History (Activity & Timeline) */}
                    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 transition-colors">
                        <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-6">İlan Geçmişi ve Aktiviteler</h3>
                        <ol className="relative border-l border-gray-200 dark:border-slate-700 ml-3">
                            {/* Activities related to this property */}
                            {propertyActivities.map((activity) => (
                                <li key={activity.id} className="mb-8 ml-6">
                                    <span className="absolute flex items-center justify-center w-8 h-8 bg-sky-100 dark:bg-sky-900/50 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-sky-600 dark:text-sky-400">
                                        <User className="w-4 h-4" />
                                    </span>
                                    <div className="p-4 bg-white dark:bg-slate-700 border border-gray-100 dark:border-slate-600 rounded-lg shadow-sm hover:bg-sky-50/20 dark:hover:bg-sky-900/10 transition-colors">
                                        <div className="flex justify-between mb-1">
                                            <h4 className="text-sm font-semibold text-gray-900 dark:text-slate-200">{activity.type} - {activity.customerName}</h4><EntityTags type="activity" id={activity.id}/>
                                            <time className="text-xs text-gray-400 dark:text-slate-500">{activity.date}</time>
                                        </div>
                                        <p className="text-sm text-gray-600 dark:text-slate-400 italic">"{activity.description}"</p>
                                        <div className="mt-2"><ActivityListingLink url={activity.external_listing_url} /></div>
                                        <div className="mt-2">
                                            <span className={`text-xs px-2 py-0.5 rounded border ${activity.status === 'Olumlu' ? 'bg-green-50 dark:bg-green-900/30 border-green-100 dark:border-green-800 text-green-700 dark:text-green-400' :
                                                activity.status === 'Olumsuz' ? 'bg-red-50 dark:bg-red-900/30 border-red-100 dark:border-red-800 text-red-700 dark:text-red-400' :
                                                    'bg-yellow-50 dark:bg-yellow-900/30 border-yellow-100 dark:border-yellow-800 text-yellow-700 dark:text-yellow-400'
                                                }`}>
                                                Müşteri Görüşü: {activity.status}
                                            </span>
                                        </div>
                                    </div>
                                </li>
                            ))}

                            {/* Status Change Events */}
                            {(property.listingStatus === 'Satıldı' || property.listing_status === 'Satıldı') && property.soldDate && (
                                <li className="mb-8 ml-6">
                                    <span className="absolute flex items-center justify-center w-8 h-8 bg-red-100 dark:bg-red-900/50 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-red-600 dark:text-red-400">
                                        <DollarSign className="w-4 h-4" />
                                    </span>
                                    <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800 rounded-lg shadow-sm">
                                        <div className="flex justify-between mb-1">
                                            <h4 className="text-sm font-semibold text-red-800 dark:text-red-300">İlan Satıldı</h4>
                                            <time className="text-xs text-red-500 dark:text-red-400">{property.soldDate || property.sold_date}</time>
                                        </div>
                                        <p className="text-sm text-red-700 dark:text-red-400">Emlak satışı tamamlandı ve portföyden çıkarıldı.</p>
                                    </div>
                                </li>
                            )}

                            {(property.listingStatus === 'Kapora Alındı' || property.listing_status === 'Kapora Alındı') && (
                                <li className="mb-8 ml-6">
                                    <span className="absolute flex items-center justify-center w-8 h-8 bg-orange-100 dark:bg-orange-900/50 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-orange-600 dark:text-orange-400">
                                        <Banknote className="w-4 h-4" />
                                    </span>
                                    <div className="p-4 bg-orange-50 dark:bg-orange-900/20 border border-orange-100 dark:border-orange-800 rounded-lg shadow-sm">
                                        <div className="flex justify-between mb-1">
                                            <h4 className="text-sm font-semibold text-orange-800 dark:text-orange-300">Kapora Alındı</h4>
                                            <time className="text-xs text-orange-500 dark:text-orange-400">{property.depositDate || property.deposit_date || '-'}</time>
                                        </div>
                                        <p className="text-sm text-orange-700 dark:text-orange-400">
                                            <span className="font-bold">{(property.depositAmount || property.deposit_amount || 0).toLocaleString('tr-TR')} ₺</span> kapora alındı.
                                            {(property.depositBuyerName || property.deposit_buyer_name) && (
                                                <span> Müşteri: <strong>{property.depositBuyerName || property.deposit_buyer_name}</strong></span>
                                            )}
                                        </p>
                                        {(property.depositNotes || property.deposit_notes) && (
                                            <p className="text-xs text-orange-600 dark:text-orange-500 mt-1 italic">Not: {property.depositNotes || property.deposit_notes}</p>
                                        )}
                                    </div>
                                </li>
                            )}

                            {(property.listingStatus === 'Pasif' || property.listing_status === 'Pasif') && (
                                <li className="mb-8 ml-6">
                                    <span className="absolute flex items-center justify-center w-8 h-8 bg-gray-200 dark:bg-gray-600 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-gray-600 dark:text-gray-300">
                                        <Ban className="w-4 h-4" />
                                    </span>
                                    <div className="p-4 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-sm">
                                        <div className="flex justify-between mb-1">
                                            <h4 className="text-sm font-semibold text-gray-800 dark:text-gray-200">İlan Pasife Alındı</h4>
                                            <time className="text-xs text-gray-500 dark:text-gray-400">-</time>
                                        </div>
                                        <p className="text-sm text-gray-600 dark:text-gray-400">
                                            Neden: <strong>{property.inactiveReason || property.inactive_reason || 'Belirtilmedi'}</strong>
                                        </p>
                                    </div>
                                </li>
                            )}

                            {/* Standard System Events */}
                            <li className="mb-8 ml-6">
                                <span className="absolute flex items-center justify-center w-8 h-8 bg-indigo-100 dark:bg-indigo-900/50 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-indigo-600 dark:text-indigo-400">
                                    <Layout className="w-4 h-4" />
                                </span>
                                <div className="p-4 bg-white dark:bg-slate-700 border border-gray-100 dark:border-slate-600 rounded-lg shadow-sm">
                                    <div className="flex justify-between mb-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-slate-200">İlan Yayına Alındı</h4>
                                        <time className="text-xs text-gray-400 dark:text-slate-500">2 Gün Önce</time>
                                    </div>
                                    <p className="text-sm text-gray-600 dark:text-slate-400">Tüm platformlarda yayınlandı.</p>
                                </div>
                            </li>
                            <li className="ml-6">
                                <span className="absolute flex items-center justify-center w-8 h-8 bg-gray-100 dark:bg-slate-600 rounded-full -left-4 ring-4 ring-white dark:ring-slate-800 text-gray-600 dark:text-slate-300">
                                    <FileCheck className="w-4 h-4" />
                                </span>
                                <div className="p-4 bg-white dark:bg-slate-700 border border-gray-100 dark:border-slate-600 rounded-lg shadow-sm">
                                    <div className="flex justify-between mb-1">
                                        <h4 className="text-sm font-semibold text-gray-900 dark:text-slate-200">Portföy Oluşturuldu</h4>
                                        <time className="text-xs text-gray-400 dark:text-slate-500">{property.listingDate || "2024-01-01"}</time>
                                    </div>
                                    <p className="text-sm text-gray-600 dark:text-slate-400">İlan taslağı sisteme kaydedildi.</p>
                                </div>
                            </li>
                        </ol>
                    </div>

                    {/* Documents Section */}
                    {isOwner && (
                        <DocumentManager
                            entityType="property"
                            entityId={property.id}
                            entityName={property.title}
                        />
                    )}
                </div>

                {/* Actions Sidebar Right Column */}
                <div className="w-full lg:w-80 space-y-4">
                    {/* Performance Panel */}
                    {metrics && (
                        <div className="bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-slate-800 dark:to-indigo-900/20 p-5 rounded-2xl shadow-sm border border-indigo-100 dark:border-indigo-900/50">
                            <div className="flex items-center gap-2 mb-4">
                                <div className="bg-indigo-600 p-1.5 rounded-lg">
                                    <BarChart3 className="w-4 h-4 text-white" />
                                </div>
                                <h3 className="font-bold text-slate-800 dark:text-white">Portfoy Performansi</h3>
                            </div>

                            {/* Interest Score */}
                            <div className="mb-4">
                                <div className="flex justify-between items-center mb-1">
                                    <span className="text-xs text-gray-500 dark:text-slate-400">Ilgi Skoru</span>
                                    <span className={`text-sm font-bold ${metrics.interestScore >= 70 ? 'text-green-600' : metrics.interestScore >= 40 ? 'text-yellow-600' : 'text-red-500'}`}>
                                        {metrics.interestScore}/100
                                    </span>
                                </div>
                                <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2">
                                    <div
                                        className={`h-2 rounded-full transition-all ${metrics.interestScore >= 70 ? 'bg-green-500' : metrics.interestScore >= 40 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                        style={{ width: `${metrics.interestScore}%` }}
                                    />
                                </div>
                            </div>

                            {/* Metrics Grid */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Calendar className="w-3.5 h-3.5 text-blue-500" />
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 uppercase">Piyasada</span>
                                    </div>
                                    <p className="text-lg font-bold text-slate-800 dark:text-white">{metrics.daysOnMarket} <span className="text-xs font-normal text-gray-400">gun</span></p>
                                </div>

                                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Eye className="w-3.5 h-3.5 text-purple-500" />
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 uppercase">Gosterim</span>
                                    </div>
                                    <p className="text-lg font-bold text-slate-800 dark:text-white">{metrics.showings}</p>
                                </div>

                                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Phone className="w-3.5 h-3.5 text-green-500" />
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 uppercase">Arama</span>
                                    </div>
                                    <p className="text-lg font-bold text-slate-800 dark:text-white">{metrics.calls}</p>
                                </div>

                                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                                    <div className="flex items-center gap-2 mb-1">
                                        <Activity className="w-3.5 h-3.5 text-orange-500" />
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 uppercase">Aktivite</span>
                                    </div>
                                    <p className="text-lg font-bold text-slate-800 dark:text-white">{metrics.totalActivities}</p>
                                </div>
                            </div>

                            {/* Activity Summary */}
                            <div className="mt-3 pt-3 border-t border-indigo-100 dark:border-slate-700">
                                <div className="flex justify-between text-xs">
                                    <span className="text-gray-500 dark:text-slate-400">
                                        <span className="inline-block w-2 h-2 rounded-full bg-green-500 mr-1"></span>
                                        Olumlu: {metrics.positiveActivities}
                                    </span>
                                    <span className="text-gray-500 dark:text-slate-400">
                                        <span className="inline-block w-2 h-2 rounded-full bg-red-500 mr-1"></span>
                                        Olumsuz: {metrics.negativeActivities}
                                    </span>
                                </div>
                            </div>

                            {/* Price per sqm */}
                            <div className="mt-3 pt-3 border-t border-indigo-100 dark:border-slate-700 flex justify-between items-center">
                                <span className="text-xs text-gray-500 dark:text-slate-400">m² Birim Fiyat</span>
                                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                    {metrics.pricePerSqm.toLocaleString('tr-TR')} TL/m²
                                </span>
                            </div>

                            {/* Last Activity */}
                            {metrics.lastActivity && (
                                <div className="mt-2 flex justify-between items-center text-xs">
                                    <span className="text-gray-500 dark:text-slate-400">Son Aktivite</span>
                                    <span className="text-gray-600 dark:text-slate-300">
                                        {new Date(metrics.lastActivity).toLocaleDateString('tr-TR')}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 sticky top-24 transition-colors">
                        <h3 className="font-bold text-slate-800 dark:text-white mb-4">Aksiyonlar</h3>
                        <div className="space-y-3">
                            <Link to="/activities/new" className="w-full bg-sky-600 text-white py-3 rounded-xl font-medium hover:bg-sky-700 transition-colors flex items-center justify-center gap-2 shadow-sm">
                                <Map className="w-4 h-4" />
                                Yer Gösterimi Ekle
                            </Link>
                            {isOwner ? (
                                <>
                                    <Link to={`/properties/edit/${id}`} className="w-full bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 py-3 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-slate-600 transition-colors flex items-center justify-center gap-2">
                                        <Edit className="w-4 h-4" />
                                        Emlağı Düzenle
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={handleDeleteProperty}
                                        disabled={deleting}
                                        className="w-full bg-white dark:bg-slate-700 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 py-3 rounded-xl font-medium hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        {deleting ? 'Siliniyor...' : 'İlanı Sil'}
                                    </button>
                                    <input
                                        ref={imageInputRef}
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={handleAddImages}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => imageInputRef.current?.click()}
                                        disabled={uploadingImages}
                                        className="w-full bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-400 py-3 rounded-xl font-medium hover:bg-sky-100 dark:hover:bg-sky-900/30 transition-colors border border-sky-100 dark:border-sky-900/50 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        {uploadingImages ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <ImagePlus className="w-4 h-4" />
                                        )}
                                        {uploadingImages ? 'Görseller Yükleniyor...' : 'Görsel Ekle'}
                                    </button>
                                    {/* Show Sale or Rental button based on property status */}
                                    {(property.listingStatus === 'Satıldı' || property.listing_status === 'Satıldı') ? (
                                        /* Property is SOLD - Show sale info and cancel option */
                                        <div className="bg-red-50 dark:bg-red-900/20 rounded-xl p-4 border border-red-200 dark:border-red-800">
                                            <div className="flex items-center gap-2 text-red-700 dark:text-red-400 font-semibold mb-3">
                                                <DollarSign className="w-5 h-5" />
                                                Bu Emlak Satıldı
                                            </div>
                                            {propertySale && (
                                                <div className="text-sm text-red-600 dark:text-red-300 space-y-1 mb-3">
                                                    <p>Satış Bedeli: {(propertySale.salePrice || propertySale.sale_price)?.toLocaleString('tr-TR')} ₺</p>
                                                    <p>Satış Tarihi: {new Date(propertySale.saleDate || propertySale.sale_date || '').toLocaleDateString('tr-TR')}</p>
                                                    <p>Komisyon: {(propertySale.commissionAmount || propertySale.commission_amount)?.toLocaleString('tr-TR')} ₺</p>
                                                </div>
                                            )}
                                            <button
                                                onClick={async () => {
                                                    if (confirm('Satışı iptal etmek istediğinize emin misiniz? Satış kaydı ve ilgili ciro bilgisi silinecek, emlak tekrar aktif olacak.')) {
                                                        setCancelingSale(true);
                                                        try {
                                                            if (propertySale) {
                                                                await deleteSale(propertySale.id, property.id);
                                                            } else {
                                                                // No sale record found, just update property status
                                                                await updateProperty({
                                                                    id: property.id,
                                                                    listing_status: 'Aktif',
                                                                    sold_date: null
                                                                });
                                                            }
                                                            toast.success('Satış iptal edildi! Emlak tekrar aktif.');
                                                        } catch (error) {
                                                            console.error('Satış iptal hatası:', error);
                                                            toast.error('İşlem başarısız oldu.');
                                                        } finally {
                                                            setCancelingSale(false);
                                                        }
                                                    }
                                                }}
                                                disabled={cancelingSale}
                                                className="w-full bg-red-600 text-white py-2 rounded-lg font-medium hover:bg-red-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                                            >
                                                {cancelingSale ? (
                                                    <>
                                                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                        İptal Ediliyor...
                                                    </>
                                                ) : (
                                                    <>
                                                        <Ban className="w-4 h-4" />
                                                        Satışı İptal Et
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    ) : (property.listingStatus === 'Kiralandı' || property.listing_status === 'Kiralandı') ? (
                                        /* Property is RENTED - Show rental info */
                                        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
                                            <div className="flex items-center gap-2 text-blue-700 dark:text-blue-400 font-semibold">
                                                <DollarSign className="w-5 h-5" />
                                                Bu Emlak Kiralandı
                                            </div>
                                            <div className="mt-3 space-y-1 text-sm text-blue-800 dark:text-blue-200">
                                                <p>İlan fiyatı: {Number(property.price ?? 0).toLocaleString('tr-TR')} ₺</p>
                                                {(propertySale?.monthlyRent ?? propertySale?.monthly_rent ?? property.current_monthly_rent) != null && (
                                                    <p>Gerçekleşen aylık kira: {Number(propertySale?.monthlyRent ?? propertySale?.monthly_rent ?? property.current_monthly_rent).toLocaleString('tr-TR')} ₺</p>
                                                )}
                                                {propertySale && (
                                                    <>
                                                        <p>Komisyon: {Number(propertySale.commissionAmount ?? propertySale.commission_amount ?? 0).toLocaleString('tr-TR')} ₺</p>
                                                        <p>KDV: {Number(propertySale.kdvAmount ?? propertySale.kdv_amount ?? 0).toLocaleString('tr-TR')} ₺</p>
                                                        <p className="font-semibold">KDV dahil tahsilat: {(Number(propertySale.commissionAmount ?? propertySale.commission_amount ?? 0) + Number(propertySale.kdvAmount ?? propertySale.kdv_amount ?? 0)).toLocaleString('tr-TR')} ₺</p>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ) : propertySale ? (
                                        <button
                                            onClick={async () => {
                                                try {
                                                    const isRental = (propertySale.transactionType || propertySale.transaction_type) === 'rental';
                                                    await updateProperty({
                                                        id: property.id,
                                                        listing_status: isRental ? 'Kiralandı' : 'Satıldı',
                                                        ...(isRental ? {
                                                            rented_date: propertySale.saleDate || propertySale.sale_date,
                                                            tenant_id: propertySale.buyerId || propertySale.buyer_id || undefined,
                                                            tenant_name: propertySale.buyerName || propertySale.buyer_name || undefined,
                                                            current_monthly_rent: propertySale.monthlyRent || propertySale.monthly_rent || undefined,
                                                            tenant_lease_end_date: propertySale.leaseEndDate || propertySale.lease_end_date || undefined
                                                        } : { sold_date: propertySale.saleDate || propertySale.sale_date })
                                                    });
                                                    toast.success('Kapanış tamamlandı; ilan aktif listeden çıkarıldı.');
                                                    navigate('/properties');
                                                } catch (error) {
                                                    console.error('Kapanış tamamlama hatası:', error);
                                                    toast.error(error instanceof Error ? error.message : 'İlan durumu güncellenemedi.');
                                                }
                                            }}
                                            className="w-full bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 py-3 rounded-xl font-medium border border-amber-200 dark:border-amber-800"
                                        >
                                            Komisyon kaydı var · Kapanışı tamamla
                                        </button>
                                    ) : property.status === 'Kiralık' ? (
                                        <button
                                            onClick={() => setShowRentalForm(true)}
                                            className="w-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 py-3 rounded-xl font-medium hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors border border-blue-100 dark:border-blue-900/50"
                                        >
                                            <DollarSign className="w-4 h-4 inline-block mr-1" />
                                            Kiraya Verildi Olarak İşaretle
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => setShowSaleForm(true)}
                                            className="w-full bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 py-3 rounded-xl font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-colors border border-emerald-100 dark:border-emerald-900/50"
                                        >
                                            <DollarSign className="w-4 h-4 inline-block mr-1" />
                                            Satış Yapıldı Olarak İşaretle
                                        </button>
                                    )}
                                    {/* Kapora buttons - show different options based on status */}
                                    {(property.listingStatus === 'Kapora Alındı' || property.listing_status === 'Kapora Alındı') ? (
                                        <>
                                            <button
                                                onClick={async () => {
                                                    if (confirm('Kaporayı iptal etmek istediğinize emin misiniz? İlan tekrar Aktif duruma geçecek.')) {
                                                        try {
                                                            await updateProperty({
                                                                id: property.id,
                                                                listing_status: 'Aktif',
                                                                deposit_amount: null,
                                                                deposit_date: null,
                                                                deposit_buyer_id: null,
                                                                deposit_buyer_name: null,
                                                                deposit_notes: null
                                                            });
                                                            toast.success('Kapora iptal edildi! İlan tekrar aktif.');
                                                        } catch (error) {
                                                            console.error('Kapora iptal hatası:', error);
                                                            toast.error('İşlem başarısız oldu.');
                                                        }
                                                    }
                                                }}
                                                className="w-full bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 py-3 rounded-xl font-medium hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors border border-red-100 dark:border-red-900/50"
                                            >
                                                <X className="w-4 h-4 inline-block mr-1" />
                                                Kaporayı İptal Et
                                            </button>
                                            <button
                                                onClick={() => {
                                                    // Pre-fill form with existing deposit data
                                                    setKaporaAmount(String(property.depositAmount || property.deposit_amount || ''));
                                                    setKaporaDate(property.depositDate || property.deposit_date || new Date().toISOString().split('T')[0]);
                                                    setKaporaBuyerId(property.depositBuyerId || property.deposit_buyer_id || '');
                                                    setKaporaNotes(property.depositNotes || property.deposit_notes || '');
                                                    setShowStatusModal('kapora');
                                                }}
                                                className="w-full bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 py-3 rounded-xl font-medium hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors border border-orange-100 dark:border-orange-900/50"
                                            >
                                                <Edit className="w-4 h-4 inline-block mr-1" />
                                                Kaporayı Düzenle
                                            </button>
                                        </>
                                    ) : (
                                        <button
                                            onClick={() => setShowStatusModal('kapora')}
                                            className="w-full bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-400 py-3 rounded-xl font-medium hover:bg-orange-100 dark:hover:bg-orange-900/30 transition-colors border border-orange-100 dark:border-orange-900/50"
                                        >
                                            <Banknote className="w-4 h-4 inline-block mr-1" />
                                            Kapora Alındı
                                        </button>
                                    )}
                                    <button
                                        onClick={() => setShowStatusModal('pasif')}
                                        className="w-full bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 py-3 rounded-xl font-medium hover:bg-gray-100 dark:hover:bg-gray-600 transition-colors border border-gray-200 dark:border-gray-600"
                                    >
                                        <Ban className="w-4 h-4 inline-block mr-1" />
                                        Pasif Yap
                                    </button>
                                </>
                            ) : (
                                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-300 rounded-xl text-sm border border-blue-100 dark:border-blue-900">
                                    <p className="font-bold mb-1">Ofis İlanı</p>
                                    <p>Bu ilan ofis portföyündedir. Detaylı bilgi için ilgili danışman ile görüşünüz.</p>
                                </div>
                            )}
                            <button className="w-full border border-gray-200 dark:border-slate-600 text-gray-600 dark:text-slate-300 py-3 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors flex items-center justify-center gap-2">
                                <Share2 className="w-4 h-4" />
                                Paylaş
                            </button>
                        </div>

                        <div className="mt-8 border-t border-gray-100 dark:border-slate-700 pt-4">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-slate-300 mb-2">İlgili Danışman</h4>
                            <div className="flex items-center gap-3">
                                <img
                                    src={
                                        property.user_id === session?.user.id
                                            ? (userProfile.avatar || `https://ui-avatars.com/api/?name=${userProfile.name}`)
                                            : (teamMembers.find(m => m.id === property.user_id)?.avatar || `https://ui-avatars.com/api/?name=${teamMembers.find(m => m.id === property.user_id)?.name || 'Danışman'}`)
                                    }
                                    className="w-10 h-10 rounded-full"
                                    alt="Agent"
                                />
                                <div>
                                    <p className="text-sm font-medium text-slate-800 dark:text-white">
                                        {property.user_id === session?.user.id
                                            ? 'Siz (İlan Sahibi)'
                                            : (teamMembers.find(m => m.id === property.user_id)?.name || 'Ofis Danışmanı')}
                                    </p>
                                    {property.user_id === session?.user.id ? (
                                        <p className="text-xs text-green-600 font-bold mt-1">Yönetici/Sahip Yetkisi</p>
                                    ) : (
                                        <p className="text-xs text-gray-400 italic mt-1">İletişim için ofis içi görüşünüz</p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Property Owner Info - ONLY VISIBLE TO OWNER/BROKER */}
                        {isOwner && (
                            <div className="mt-6 bg-amber-50 dark:bg-amber-900/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/50">
                                <h4 className="text-sm font-bold text-amber-800 dark:text-amber-400 mb-2 flex items-center gap-2">
                                    <User className="w-4 h-4" />
                                    Mal Sahibi Bilgileri
                                </h4>
                                <div className="text-sm text-amber-900 dark:text-amber-200">
                                    <p><span className="font-semibold">İsim:</span> {property.ownerName || 'Belirtilmemiş'}</p>
                                    {/* Try to find phone from linked customer if available */}
                                    {property.ownerId && customers.find(c => c.id === property.ownerId) && (
                                        <p><span className="font-semibold">Telefon:</span> {customers.find(c => c.id === property.ownerId)?.phone}</p>
                                    )}
                                    {!property.ownerId && <p className="text-xs italic mt-1 opacity-70">Müşteri kaydı eşleşmedi.</p>}
                                    <Link to={`/customers/${property.ownerId}`} className="text-xs text-amber-600 underline mt-2 block">Müşteri Kartına Git</Link>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* SaleForm Modal */}
            {showSaleForm && property && (
                <SaleForm
                    property={property}
                    onClose={() => setShowSaleForm(false)}
                    onSave={async (sale: Sale) => {
                        let saleSaved = false;
                        try {
                            // Save sale to database
                            await addSale({ ...sale, transactionType: 'sale' });
                            saleSaved = true;

                            // Update property status to Satıldı - only send required fields
                            await updateProperty({ id: property.id, listing_status: 'Satıldı', sold_date: sale.saleDate });

                            // Create Tapu İşlemi activities for both buyer and seller (non-blocking)
                            const activityDate = sale.saleDate;
                            const activityDescription = `Tapu işlemi tamamlandı. Satış bedeli: ${sale.salePrice?.toLocaleString('tr-TR')} ₺`;

                            // Activity for Buyer (Alıcı)
                            if (sale.buyerId || sale.buyerName) {
                                try {
                                    await addActivity({
                                        id: `tapu-alici-${Date.now()}`,
                                        type: 'Tapu İşlemi',
                                        customerId: sale.buyerId || '',
                                        customerName: sale.buyerName || 'Alıcı',
                                        propertyId: property.id,
                                        propertyTitle: property.title,
                                        date: activityDate,
                                        description: `${activityDescription} (Alıcı olarak)`,
                                        status: 'Tamamlandı'
                                    });
                                } catch (e) {
                                    console.warn('Alıcı aktivitesi kaydedilemedi:', e);
                                }
                            }

                            // Activity for Seller (Satıcı - property owner)
                            if (property.ownerId || property.ownerName || property.customer_id) {
                                try {
                                    const sellerId = property.ownerId || property.customer_id || '';
                                    const sellerCustomer = customers.find(c => c.id === sellerId);
                                    const sellerName = sellerCustomer?.name || property.ownerName || 'Satıcı';

                                    await addActivity({
                                        id: `tapu-satici-${Date.now() + 1}`,
                                        type: 'Tapu İşlemi',
                                        customerId: sellerId,
                                        customerName: sellerName,
                                        propertyId: property.id,
                                        propertyTitle: property.title,
                                        date: activityDate,
                                        description: `${activityDescription} (Satıcı olarak)`,
                                        status: 'Tamamlandı'
                                    });
                                } catch (e) {
                                    console.warn('Satıcı aktivitesi kaydedilemedi:', e);
                                }
                            }

                            setShowSaleForm(false);
                            toast.success('Satış başarıyla kaydedildi!');
                            navigate('/properties');
                        } catch (error) {
                            console.error('Satış kaydetme hatası:', error);
                            if (saleSaved) setShowSaleForm(false);
                            toast.error(saleSaved ? 'Komisyon kaydedildi; ilan durumu güncellenemedi. “Kapanışı tamamla” ile tekrar deneyin.' : 'Satış kaydedilemedi. Lütfen tekrar deneyin.');
                        }
                    }}
                />
            )}

            {/* RentalForm Modal */}
            {showRentalForm && property && (
                <RentalForm
                    property={property}
                    onClose={() => setShowRentalForm(false)}
                    onSave={async (sale: Sale) => {
                        let saleSaved = false;
                        try {
                            // Save rental to database (as sale with transactionType='rental')
                            await addSale(sale);
                            saleSaved = true;

                            // Update property status to Kiralandı
                            await updateProperty({
                                id: property.id,
                                listing_status: 'Kiralandı',
                                rented_date: sale.saleDate,
                                tenant_id: sale.buyerId || undefined,
                                tenant_name: sale.buyerName || undefined,
                                current_monthly_rent: sale.monthlyRent,
                                tenant_lease_end_date: sale.leaseEndDate,
                            });

                            // Aktivite hatası kapanış kaydını başarısız göstermemeli.
                            try {
                                // Kapanış, kira başlangıcına değil yapıldığı güne; hem kiracıya hem mal sahibine yazılır.
                                const now = new Date();
                                const ownerId = property.ownerId || property.customer_id || '';
                                const ownerName = customers.find(c => c.id === ownerId)?.name || property.ownerName || '';
                                const start = new Date(`${sale.saleDate}T12:00:00`).toLocaleDateString('tr-TR');
                                const terms = `Aylık kira: ${sale.monthlyRent?.toLocaleString('tr-TR')} ₺, Süre: ${sale.leaseDuration} ay. Kira başlangıcı: ${start}`;
                                const closing = {
                                    type: 'Kira Kontratı' as const,
                                    propertyId: property.id,
                                    propertyTitle: property.title,
                                    date: now.toLocaleDateString('sv-SE'),
                                    time: now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
                                    status: 'Tamamlandı' as const,
                                };
                                const closingId = `rental-activity-${now.getTime()}`;
                                await addActivity({
                                    ...closing, id: closingId,
                                    customerId: sale.buyerId || '',
                                    customerName: sale.buyerName || 'Kiracı',
                                    description: `Kiralama kapandı, kontrat yapıldı. ${terms}${ownerName ? `. Mal sahibi: ${ownerName}` : ''}`,
                                });
                                if (ownerId) await addActivity({
                                    ...closing, id: `${closingId}-owner`,
                                    customerId: ownerId,
                                    customerName: ownerName || 'Mal sahibi',
                                    description: `Dairesi kiralandı, kontrat yapıldı. Kiracı: ${sale.buyerName || '—'}. ${terms}`,
                                });
                            } catch (activityError) {
                                console.warn('Kiralama aktivitesi kaydedilemedi:', activityError);
                                toast.error('Kiralama kaydedildi ama aktivite müşteri kartına yazılamadı.');
                            }

                            setShowRentalForm(false);
                            toast.success('Kiralama başarıyla kaydedildi!');
                            navigate('/properties');
                        } catch (error) {
                            console.error('Kiralama kaydetme hatası:', error);
                            if (saleSaved) setShowRentalForm(false);
                            toast.error(saleSaved ? 'Komisyon kaydedildi; ilan durumu güncellenemedi. “Kapanışı tamamla” ile tekrar deneyin.' : 'Kiralama kaydedilemedi. Lütfen tekrar deneyin.');
                        }
                    }}
                />
            )}

            {/* Pasif Modal */}
            {showStatusModal === 'pasif' && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 animate-fade-in">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-slate-800 dark:text-white">İlanı Pasife Al</h3>
                            <button onClick={() => setShowStatusModal(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Pasif Nedeni</label>
                                <select
                                    value={inactiveReason}
                                    onChange={(e) => setInactiveReason(e.target.value)}
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                                >
                                    <option value="">Neden seçiniz...</option>
                                    <option value="Sahibi İstedi">Sahibi İstedi</option>
                                    <option value="Fiyat Değişikliği">Fiyat Değişikliği</option>
                                    <option value="Taşındı">Taşındı</option>
                                    <option value="Sözleşme Bitti">Sözleşme Bitti</option>
                                    <option value="Diğer">Diğer</option>
                                </select>
                            </div>
                            {inactiveReason === 'Diğer' && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Diğer Neden</label>
                                    <input
                                        type="text"
                                        value={customReason}
                                        onChange={(e) => setCustomReason(e.target.value)}
                                        placeholder="Pasif yapma nedenini yazınız..."
                                        className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                                    />
                                </div>
                            )}
                            <div className="flex gap-3 pt-4">
                                <button
                                    onClick={() => setShowStatusModal(null)}
                                    className="flex-1 py-3 border border-gray-200 dark:border-slate-600 rounded-xl text-gray-600 dark:text-slate-300 font-medium hover:bg-gray-50 dark:hover:bg-slate-700"
                                >
                                    İptal
                                </button>
                                <button
                                    onClick={async () => {
                                        const finalReason = inactiveReason === 'Diğer' ? customReason : inactiveReason;
                                        if (!finalReason) {
                                            toast.error('Lütfen pasif nedeni seçiniz veya yazınız.');
                                            return;
                                        }
                                        try {
                                            await updateProperty({
                                                id: property.id,
                                                listing_status: 'Pasif',
                                                inactive_reason: finalReason
                                            });
                                            setShowStatusModal(null);
                                            setInactiveReason('');
                                            setCustomReason('');
                                            toast.success('İlan pasife alındı.');
                                        } catch (error) {
                                            console.error('Pasife alma hatası:', error);
                                            toast.error('İşlem başarısız oldu.');
                                        }
                                    }}
                                    className="flex-1 py-3 bg-gray-600 text-white rounded-xl font-medium hover:bg-gray-700"
                                >
                                    Pasife Al
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Kapora Modal */}
            {showStatusModal === 'kapora' && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-md p-6 animate-fade-in">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                <Banknote className="w-5 h-5 text-orange-500" />
                                Kapora Alındı
                            </h3>
                            <button onClick={() => setShowStatusModal(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Kapora Miktarı (₺)</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    value={kaporaAmount ? parseInt(kaporaAmount.replace(/\./g, '') || '0').toLocaleString('tr-TR') : ''}
                                    onChange={(e) => {
                                        // Remove dots and non-numeric characters, keep only digits
                                        const rawValue = e.target.value.replace(/\./g, '').replace(/[^0-9]/g, '');
                                        setKaporaAmount(rawValue);
                                    }}
                                    placeholder="Örn: 50.000"
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-right font-semibold text-lg"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Kapora Tarihi</label>
                                <input
                                    type="date"
                                    value={kaporaDate}
                                    onChange={(e) => setKaporaDate(e.target.value)}
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Kapora Veren Müşteri</label>
                                <select
                                    value={kaporaBuyerId}
                                    onChange={(e) => setKaporaBuyerId(e.target.value)}
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                                >
                                    <option value="">Müşteri seçiniz...</option>
                                    {customers.filter(c => c.customerType === 'Alıcı' || c.customerType === 'Kiracı Adayı').map(customer => (
                                        <option key={customer.id} value={customer.id}>{customer.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-2">Notlar (Opsiyonel)</label>
                                <textarea
                                    value={kaporaNotes}
                                    onChange={(e) => setKaporaNotes(e.target.value)}
                                    placeholder="Kapora ile ilgili notlar..."
                                    rows={2}
                                    className="w-full border border-gray-200 dark:border-slate-600 rounded-xl p-3 bg-white dark:bg-slate-700 text-slate-800 dark:text-white resize-none"
                                />
                            </div>
                            <div className="flex gap-3 pt-4">
                                <button
                                    onClick={() => setShowStatusModal(null)}
                                    className="flex-1 py-3 border border-gray-200 dark:border-slate-600 rounded-xl text-gray-600 dark:text-slate-300 font-medium hover:bg-gray-50 dark:hover:bg-slate-700"
                                >
                                    İptal
                                </button>
                                <button
                                    onClick={async () => {
                                        if (!kaporaAmount || !kaporaBuyerId) {
                                            toast.error('Lütfen kapora miktarı ve müşteri seçiniz.');
                                            return;
                                        }
                                        try {
                                            const selectedCustomer = customers.find(c => c.id === kaporaBuyerId);

                                            // 1. Update property with deposit info
                                            await updateProperty({
                                                id: property.id,
                                                listing_status: 'Kapora Alındı',
                                                deposit_amount: parseFloat(kaporaAmount),
                                                deposit_date: kaporaDate,
                                                deposit_buyer_id: kaporaBuyerId,
                                                deposit_buyer_name: selectedCustomer?.name || '',
                                                deposit_notes: kaporaNotes
                                            });

                                            // 2. Create activity record (optional - don't fail the whole operation)
                                            try {
                                                await addActivity({
                                                    id: '', // will be generated by database
                                                    type: 'Kapora Alındı',
                                                    date: kaporaDate,
                                                    propertyId: property.id,
                                                    propertyTitle: property.title,
                                                    customerId: kaporaBuyerId,
                                                    customerName: selectedCustomer?.name || '',
                                                    description: `${parseFloat(kaporaAmount).toLocaleString('tr-TR')} ₺ kapora alındı. ${kaporaNotes ? 'Not: ' + kaporaNotes : ''}`,
                                                    status: 'Olumlu'
                                                });
                                            } catch (activityError) {
                                                console.warn('Aktivite oluşturulamadı:', activityError);
                                            }

                                            // Close modal and reset form
                                            setShowStatusModal(null);
                                            setKaporaAmount('');
                                            setKaporaBuyerId('');
                                            setKaporaNotes('');
                                            toast.success('Kapora başarıyla kaydedildi!');

                                            // Small delay then refresh to show updates
                                            setTimeout(() => window.location.reload(), 500);
                                        } catch (error) {
                                            console.error('Kapora kaydetme hatası:', error);
                                            toast.error('İşlem başarısız oldu.');
                                        }
                                    }}
                                    className="flex-1 py-3 bg-orange-500 text-white rounded-xl font-medium hover:bg-orange-600"
                                >
                                    Kaydet
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default PropertyDetail;
