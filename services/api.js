// services/api.js
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '../scr/config';

const api = axios.create({ baseURL: `${BASE_URL}/api`, timeout: 15000 });

api.interceptors.request.use(async (config) => {
    const token = await AsyncStorage.getItem('access_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

export const getDashboardData = async () => {
    try {
        const response = await api.get('/dashboard/');
        return response.data.data || response.data;
    } catch (error) {
        console.error('Error fetching dashboard data:', error);
        return null;
    }
};

export default api;
